const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

const app = express();
const PORT = 5000;
const DB_FILE = path.join(__dirname, 'db.json');

app.use(cors());
app.use(express.json());

// ─── DB ──────────────────────────────────────────────────────
function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({
      users: [], expenses: [], goals: [], sessions: [], splitGroups: []
    }, null, 2));
  }
  const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
  if (!data.splitGroups) data.splitGroups = [];
  return data;
}
function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}
function hashPassword(pwd) {
  return crypto.createHash('sha256').update(pwd + 'budgetiq_salt_2024').digest('hex');
}
function safeUser(u) {
  const { password: _, ...s } = u; return s;
}

// ─── AUTH MIDDLEWARE ──────────────────────────────────────────
function auth(req, res, next) {
  const token = req.headers['authorization'];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  const db = readDB();
  const session = db.sessions.find(s => s.token === token);
  if (!session) return res.status(401).json({ error: 'Invalid session' });
  const user = db.users.find(u => u.id === session.userId);
  if (!user) return res.status(401).json({ error: 'User not found' });
  req.userId = user.id;
  req.user = user;
  next();
}

// ─── AUTH ROUTES ─────────────────────────────────────────────
app.post('/api/auth/signup', (req, res) => {
  const { name, email, password, balance, minBalance } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'All fields required' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  const db = readDB();
  if (db.users.find(u => u.email === email.toLowerCase().trim()))
    return res.status(400).json({ error: 'Email already registered' });
  const user = {
    id: uuidv4(), name: name.trim(),
    email: email.toLowerCase().trim(), password: hashPassword(password),
    balance: parseFloat(balance) || 10000,
    minBalance: parseFloat(minBalance) || 1000,
    currency: '₹', createdAt: new Date().toISOString()
  };
  db.users.push(user);
  const token = uuidv4();
  db.sessions.push({ token, userId: user.id });
  writeDB(db);
  res.json({ token, user: safeUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  const db = readDB();
  const user = db.users.find(u => u.email === email.toLowerCase().trim());
  if (!user || user.password !== hashPassword(password))
    return res.status(401).json({ error: 'Invalid email or password' });
  const token = uuidv4();
  db.sessions.push({ token, userId: user.id });
  writeDB(db);
  res.json({ token, user: safeUser(user) });
});

app.post('/api/auth/logout', auth, (req, res) => {
  const token = req.headers['authorization'];
  const db = readDB();
  db.sessions = db.sessions.filter(s => s.token !== token);
  writeDB(db);
  res.json({ success: true });
});

// ─── USER ────────────────────────────────────────────────────
app.get('/api/user', auth, (req, res) => res.json(safeUser(req.user)));

app.put('/api/user', auth, (req, res) => {
  const db = readDB();
  const idx = db.users.findIndex(u => u.id === req.userId);
  ['name', 'balance', 'minBalance'].forEach(k => {
    if (req.body[k] !== undefined) db.users[idx][k] = req.body[k];
  });
  writeDB(db);
  res.json(safeUser(db.users[idx]));
});

// ─── EXPENSES ────────────────────────────────────────────────
app.get('/api/expenses', auth, (req, res) => {
  const db = readDB();
  res.json((db.expenses || []).filter(e => e.userId === req.userId)
    .sort((a, b) => new Date(b.date) - new Date(a.date)));
});

app.post('/api/expenses', auth, (req, res) => {
  const db = readDB();
  const { amount, category, description, type } = req.body;
  if (!amount || !category || !description) return res.status(400).json({ error: 'Missing fields' });

  const numAmount = parseFloat(amount);
  const userIdx = db.users.findIndex(u => u.id === req.userId);
  const user = db.users[userIdx];

  // ── NEGATIVE BALANCE FIX: block if expense would make balance go negative ──
  if (type === 'expense') {
    if (numAmount > user.balance) {
      return res.status(400).json({
        error: `Insufficient balance! You only have ₹${user.balance.toFixed(0)} but tried to spend ₹${numAmount.toFixed(0)}. Your balance cannot go negative.`
      });
    }
  }

  let belowMinimum = false, warning = null;
  if (type === 'expense') {
    const newBalance = user.balance - numAmount;
    if (newBalance < user.minBalance) {
      belowMinimum = true;
      const deficit = (user.minBalance - newBalance).toFixed(0);
      warning = `Balance dropped to ₹${newBalance.toFixed(0)}, below your safety minimum of ₹${user.minBalance}. Add ₹${deficit} to restore safety.`;
    }
  }

  const expense = {
    id: uuidv4(), userId: req.userId,
    amount: numAmount, category, description,
    type: type || 'expense', date: new Date().toISOString()
  };
  if (!db.expenses) db.expenses = [];
  db.expenses.push(expense);

  if (type === 'expense') db.users[userIdx].balance -= numAmount;
  else db.users[userIdx].balance += numAmount;

  writeDB(db);
  res.json({ expense, user: safeUser(db.users[userIdx]), belowMinimum, warning });
});

app.delete('/api/expenses/:id', auth, (req, res) => {
  const db = readDB();
  const exp = (db.expenses || []).find(e => e.id === req.params.id && e.userId === req.userId);
  if (!exp) return res.status(404).json({ error: 'Not found' });
  const userIdx = db.users.findIndex(u => u.id === req.userId);
  if (exp.type === 'expense') db.users[userIdx].balance += exp.amount;
  else db.users[userIdx].balance -= exp.amount;
  db.expenses = db.expenses.filter(e => e.id !== req.params.id);
  writeDB(db);
  res.json({ success: true, user: safeUser(db.users[userIdx]) });
});

// ─── GOALS ───────────────────────────────────────────────────
app.get('/api/goals', auth, (req, res) => {
  const db = readDB();
  res.json((db.goals || []).filter(g => g.userId === req.userId));
});
app.post('/api/goals', auth, (req, res) => {
  const db = readDB();
  const goal = {
    id: uuidv4(), userId: req.userId,
    name: req.body.name, targetAmount: parseFloat(req.body.targetAmount),
    savedAmount: 0, deadline: req.body.deadline, createdAt: new Date().toISOString()
  };
  if (!db.goals) db.goals = [];
  db.goals.push(goal);
  writeDB(db);
  res.json(goal);
});
app.put('/api/goals/:id', auth, (req, res) => {
  const db = readDB();
  const goal = (db.goals || []).find(g => g.id === req.params.id && g.userId === req.userId);
  if (!goal) return res.status(404).json({ error: 'Not found' });
  goal.savedAmount = parseFloat(req.body.savedAmount);
  writeDB(db);
  res.json(goal);
});
app.delete('/api/goals/:id', auth, (req, res) => {
  const db = readDB();
  db.goals = (db.goals || []).filter(g => !(g.id === req.params.id && g.userId === req.userId));
  writeDB(db);
  res.json({ success: true });
});

// ─── ANALYTICS ───────────────────────────────────────────────
app.get('/api/analytics', auth, (req, res) => {
  const db = readDB();
  const allExp = (db.expenses || []).filter(e => e.userId === req.userId);
  const expenses = allExp.filter(e => e.type === 'expense');
  const byCategory = {};
  expenses.forEach(e => { byCategory[e.category] = (byCategory[e.category] || 0) + e.amount; });
  const daily = {};
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    daily[d.toISOString().split('T')[0]] = 0;
  }
  expenses.forEach(e => { const k = e.date.split('T')[0]; if (daily[k] !== undefined) daily[k] += e.amount; });
  const monthly = {};
  expenses.forEach(e => { const k = e.date.substring(0, 7); monthly[k] = (monthly[k] || 0) + e.amount; });
  res.json({
    byCategory, daily, monthly,
    totalExpense: expenses.reduce((s, e) => s + e.amount, 0),
    totalIncome: allExp.filter(e => e.type === 'income').reduce((s, e) => s + e.amount, 0)
  });
});

// ─── SPLIT GROUPS ────────────────────────────────────────────

// GET all groups for user
app.get('/api/split/groups', auth, (req, res) => {
  const db = readDB();
  const groups = (db.splitGroups || []).filter(g => g.members.some(m => m.userId === req.userId));
  res.json(groups);
});

// CREATE group
app.post('/api/split/groups', auth, (req, res) => {
  const { name, members } = req.body; // members: [{name: string}]
  if (!name || !members || !members.length) return res.status(400).json({ error: 'Name and members required' });
  const db = readDB();
  const group = {
    id: uuidv4(),
    name: name.trim(),
    createdBy: req.userId,
    createdAt: new Date().toISOString(),
    members: [
      { id: req.userId, name: req.user.name, userId: req.userId, isRegistered: true },
      ...members.map(m => ({ id: uuidv4(), name: m.name.trim(), userId: null, isRegistered: false }))
    ],
    expenses: []
  };
  if (!db.splitGroups) db.splitGroups = [];
  db.splitGroups.push(group);
  writeDB(db);
  res.json(group);
});

// GET single group
app.get('/api/split/groups/:id', auth, (req, res) => {
  const db = readDB();
  const group = (db.splitGroups || []).find(g => g.id === req.params.id);
  if (!group) return res.status(404).json({ error: 'Group not found' });
  if (!group.members.some(m => m.userId === req.userId))
    return res.status(403).json({ error: 'Access denied' });
  res.json(group);
});

// ADD expense to group
app.post('/api/split/groups/:id/expenses', auth, (req, res) => {
  const db = readDB();
  const group = (db.splitGroups || []).find(g => g.id === req.params.id);
  if (!group) return res.status(404).json({ error: 'Group not found' });
  if (!group.members.some(m => m.userId === req.userId))
    return res.status(403).json({ error: 'Access denied' });

  const { description, amount, paidByMemberId, splitAmong } = req.body;
  // splitAmong: array of member IDs to split among (or all if not provided)
  if (!description || !amount || !paidByMemberId) return res.status(400).json({ error: 'Missing fields' });

  const numAmount = parseFloat(amount);
  const splitIds = splitAmong && splitAmong.length ? splitAmong : group.members.map(m => m.id);

  const expense = {
    id: uuidv4(),
    description: description.trim(),
    amount: numAmount,
    paidByMemberId,
    splitAmong: splitIds,
    date: new Date().toISOString(),
    addedByUserId: req.userId
  };

  group.expenses.push(expense);
  writeDB(db);
  res.json({ expense, group });
});

// DELETE group expense
app.delete('/api/split/groups/:id/expenses/:expId', auth, (req, res) => {
  const db = readDB();
  const group = (db.splitGroups || []).find(g => g.id === req.params.id);
  if (!group) return res.status(404).json({ error: 'Not found' });
  group.expenses = group.expenses.filter(e => e.id !== req.params.expId);
  writeDB(db);
  res.json({ success: true, group });
});

// CALCULATE SETTLEMENT — who owes whom
app.get('/api/split/groups/:id/settle', auth, (req, res) => {
  const db = readDB();
  const group = (db.splitGroups || []).find(g => g.id === req.params.id);
  if (!group) return res.status(404).json({ error: 'Not found' });

  // Net balance per member (positive = owed money, negative = owes money)
  const balances = {};
  group.members.forEach(m => { balances[m.id] = 0; });

  group.expenses.forEach(exp => {
    const shareCount = exp.splitAmong.length;
    const share = exp.amount / shareCount;
    // payer gets credited
    balances[exp.paidByMemberId] = (balances[exp.paidByMemberId] || 0) + exp.amount;
    // each person in split gets debited
    exp.splitAmong.forEach(mId => {
      balances[mId] = (balances[mId] || 0) - share;
    });
  });

  // Simplify: greedy algorithm to minimize transactions
  const settlements = [];
  const debtors = Object.entries(balances).filter(([,v]) => v < -0.01).map(([id,v]) => ({id, amount: -v}));
  const creditors = Object.entries(balances).filter(([,v]) => v > 0.01).map(([id,v]) => ({id, amount: v}));

  debtors.sort((a,b) => b.amount - a.amount);
  creditors.sort((a,b) => b.amount - a.amount);

  let i=0, j=0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    settlements.push({
      from: debtors[i].id,
      to: creditors[j].id,
      amount: Math.round(pay * 100) / 100,
      fromName: group.members.find(m=>m.id===debtors[i].id)?.name || '?',
      toName: group.members.find(m=>m.id===creditors[j].id)?.name || '?'
    });
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount < 0.01) i++;
    if (creditors[j].amount < 0.01) j++;
  }

  const memberBalances = group.members.map(m => ({
    ...m,
    netBalance: Math.round((balances[m.id] || 0) * 100) / 100,
    totalPaid: group.expenses.filter(e => e.paidByMemberId === m.id).reduce((s,e) => s+e.amount, 0),
    totalShare: group.expenses.reduce((s,e) => {
      if (e.splitAmong.includes(m.id)) return s + e.amount/e.splitAmong.length;
      return s;
    }, 0)
  }));

  res.json({ settlements, memberBalances, totalExpenses: group.expenses.reduce((s,e)=>s+e.amount,0) });
});

// DELETE group
app.delete('/api/split/groups/:id', auth, (req, res) => {
  const db = readDB();
  db.splitGroups = (db.splitGroups||[]).filter(g => g.id !== req.params.id);
  writeDB(db);
  res.json({ success: true });
});

app.listen(PORT, () => console.log(`✅ BudgetIQ v2 running on http://localhost:${PORT}`));
