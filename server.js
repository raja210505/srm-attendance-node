
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));

const db = new sqlite3.Database('./attendance.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reg_no TEXT UNIQUE,
    name TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER,
    date TEXT,
    status TEXT
  )`);

  db.run(`INSERT OR IGNORE INTO students (reg_no, name) VALUES
    ('SRM001', 'Arun Kumar'),
    ('SRM002', 'Priya Sharma'),
    ('SRM003', 'Rahul Singh')
  `);
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'views/login.html'));
});

app.post('/login', (req, res) => {
  res.redirect('/dashboard');
});

app.get('/dashboard', (req, res) => {
  const today = new Date().toLocaleDateString('en-GB');
  db.all('SELECT * FROM students', (err, students) => {
    let html = fs.readFileSync('./views/dashboard.html', 'utf8');
    let rows = students.map(s => `
      <tr>
        <td>${s.reg_no}</td>
        <td>${s.name}</td>
        <td>
          <select name="${s.id}">
            <option value="Present">Present</option>
            <option value="Absent">Absent</option>
          </select>
        </td>
      </tr>`).join('');

    html = html.replace('{{DATE}}', today);
    html = html.replace('{{ROWS}}', rows);
    res.send(html);
  });
});

app.post('/mark', (req, res) => {
  const date = new Date().toLocaleDateString('en-GB');
  Object.keys(req.body).forEach(id => {
    db.run('INSERT INTO attendance (student_id, date, status) VALUES (?, ?, ?)',
      [id, date, req.body[id]]);
  });
  res.redirect('/dashboard');
});

app.get('/export', (req, res) => {
  const date = new Date().toLocaleDateString('en-GB');
  const doc = new PDFDocument();
  const filePath = './absentees.pdf';

  doc.pipe(fs.createWriteStream(filePath));
  doc.fontSize(16).text(`Absent Students Report - ${date}`);
  doc.moveDown();

  db.all(`SELECT s.reg_no, s.name FROM attendance a
          JOIN students s ON a.student_id = s.id
          WHERE a.date = ? AND a.status = 'Absent'`, [date], (err, rows) => {
    rows.forEach(r => doc.text(`${r.reg_no} - ${r.name}`));
    doc.end();
    db.run('DELETE FROM attendance WHERE date = ?', [date]);
    res.download(filePath);
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
