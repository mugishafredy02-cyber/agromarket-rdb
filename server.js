const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');

const app = express();
app.use(cors());
app.use(bodyParser.json({ limit: '5mb' }));

// Gutanga dosiye za frontend (yaba iri muri 'public' cyangwa mu muzi w'umushingi)
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(__dirname));

let farmers = [
  { id: 1, name: 'Jean Farm Ltd', phone: '0788000001', district: 'Musanze', rdbCertificate: 'RDB-1093842' },
  { id: 2, name: 'Musanze Coop', phone: '0788000002', district: 'Musanze', rdbCertificate: 'RDB-1049281' },
  { id: 3, name: 'Babo Farm', phone: '0788000003', district: 'Bugesera', rdbCertificate: 'RDB-1102934' },
  { id: 4, name: 'Nyagatare Farmers', phone: '0788000004', district: 'Nyagatare', rdbCertificate: 'RDB-1088411' }
];

let produce = [
  {
    id: 101,
    user_id: 1,
    name: 'Ibirayi bya Kinigi',
    category: 'Ibirayi',
    grade: 'Grade A',
    farmer: 'Jean Farm Ltd',
    district: 'Musanze',
    rdbCertificate: 'RDB-1093842',
    rdbVerified: true,
    agentVerified: true,
    price: 400,
    qtyKg: 12000,
    hasPhoto: false
  },
  {
    id: 102,
    user_id: 2,
    name: 'Ibigori byumye',
    category: 'Ibigori',
    grade: 'Grade A',
    farmer: 'Musanze Coop',
    district: 'Musanze',
    rdbCertificate: 'RDB-1049281',
    rdbVerified: true,
    agentVerified: true,
    price: 350,
    qtyKg: 5000,
    hasPhoto: false
  },
  {
    id: 103,
    user_id: 3,
    name: 'Inyanya',
    category: 'Imboga',
    grade: 'Grade A',
    farmer: 'Babo Farm',
    district: 'Bugesera',
    rdbCertificate: 'RDB-1102934',
    rdbVerified: true,
    agentVerified: false,
    price: 600,
    qtyKg: 500,
    hasPhoto: false
  },
  {
    id: 104,
    user_id: 4,
    name: 'Ibishyimbo bitukura',
    category: 'Ibishyimbo',
    grade: 'Grade A',
    farmer: 'Nyagatare Farmers',
    district: 'Nyagatare',
    rdbCertificate: 'RDB-1088411',
    rdbVerified: true,
    agentVerified: true,
    price: 750,
    qtyKg: 3000,
    hasPhoto: false
  }
];

let orders = [];

// Imibare y'isoko
app.get('/api/dashboard/stats', (req, res) => {
  const uniqueFarmsFromProduce = new Set(produce.map(p => p.farmer)).size;
  const totalFarmers = Math.max(farmers.length, uniqueFarmsFromProduce);
  const totalProduceTypes = new Set(produce.map(p => p.category)).size;
  const totalStockKg = produce.reduce((sum, p) => sum + Number(p.qtyKg || 0), 0);
  const totalMarketValueRwf = produce.reduce((sum, p) => sum + (Number(p.qtyKg || 0) * Number(p.price || 0)), 0);

  res.json({
    success: true,
    stats: {
      totalFarmers,
      totalProduceTypes,
      totalStockKg,
      totalMarketValueRwf
    }
  });
});

// Gushaka no gufata umusaruro
app.get('/api/produce', (req, res) => {
  const q = (req.query.q || '').toLowerCase().trim();
  const category = (req.query.category || '').trim();

  const data = produce.filter(item => {
    const matchCat = !category || item.category === category;
    const matchQ = !q ||
      item.name.toLowerCase().includes(q) ||
      item.district.toLowerCase().includes(q) ||
      item.farmer.toLowerCase().includes(q) ||
      (item.grade || '').toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  res.json({ success: true, data });
});

// Kwiyandikisha no kwinjira k'umuhinzi (JWT-like simple token)
app.post('/api/farmers/register', (req, res) => {
  const { farmName, phone, district, sector, rdbCertificate } = req.body;
  if (!farmName || !phone) {
    return res.json({ success: false, message: 'Uzuza izina na telefone.' });
  }
  const existing = farmers.find(f => f.phone === phone);
  if (existing) {
    return res.json({ success: false, message: 'Iyi telefone isanzwe yiyandikishije.' });
  }
  const farmer = {
    id: Date.now(),
    name: farmName,
    phone,
    district: district || 'Musanze',
    sector: sector || '',
    rdbCertificate: rdbCertificate || ''
  };
  farmers.push(farmer);
  const token = 'demo.' + Buffer.from(JSON.stringify({ id: farmer.id, name: farmer.name })).toString('base64') + '.sig';
  res.json({ success: true, message: 'Kwiyandikisha byagenze neza!', token, name: farmer.name });
});

app.post('/api/farmers/login', (req, res) => {
  const { phone } = req.body;
  let farmer = farmers.find(f => f.phone === phone);
  if (!farmer) {
    farmer = { id: Date.now(), name: 'Umuhinzi (' + phone + ')', phone };
    farmers.push(farmer);
  }
  const token = 'demo.' + Buffer.from(JSON.stringify({ id: farmer.id, name: farmer.name })).toString('base64') + '.sig';
  res.json({ success: true, token, name: farmer.name });
});

function getUserFromReq(req) {
  const auth = req.headers.authorization || '';
  const parts = auth.split(' ')[1]?.split('.');
  if (!parts || parts.length < 2) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

// Gushyiraho umusaruro mushya
app.post('/api/produce', (req, res) => {
  const user = getUserFromReq(req);
  if (!user) return res.status(401).json({ success: false, message: 'Banza winjire kuri konti.' });

  const { name, category, grade = 'Grade A', farmer, district, rdbCertificate = '', price, qtyKg, photo } = req.body;
  if (!name || !farmer || !district || !price || !qtyKg) {
    return res.json({ success: false, message: 'Uzuza amakuru yose akenewe.' });
  }

  const rdbClean = String(rdbCertificate || '').trim();
  const newItem = {
    id: Date.now(),
    user_id: user.id,
    name: String(name).trim(),
    category: category || 'Ibindi',
    grade,
    farmer: String(farmer).trim(),
    district: String(district).trim(),
    rdbCertificate: rdbClean,
    rdbVerified: Boolean(rdbClean),
    agentVerified: false,
    price: Number(price),
    qtyKg: Number(qtyKg),
    hasPhoto: Boolean(photo),
    photoData: photo || null
  };

  produce.unshift(newItem);
  res.json({ success: true, message: 'Umusaruro washyizwe ku isoko neza!', data: newItem });
});

app.get('/api/produce/:id/photo', (req, res) => {
  const item = produce.find(p => String(p.id) === String(req.params.id));
  if (!item || !item.photoData) return res.status(404).end();
  const matches = item.photoData.match(/^data:(.+);base64,(.+)$/);
  if (!matches) return res.status(400).end();
  res.setHeader('Content-Type', matches[1]);
  res.send(Buffer.from(matches[2], 'base64'));
});

app.delete('/api/produce/:id', (req, res) => {
  const user = getUserFromReq(req);
  if (!user) return res.status(401).json({ success: false, message: 'Banza winjire.' });
  const idx = produce.findIndex(p => String(p.id) === String(req.params.id) && p.user_id === user.id);
  if (idx === -1) return res.json({ success: false, message: 'Ntabwo byashobotse gusiba uyu musaruro.' });
  produce.splice(idx, 1);
  res.json({ success: true, message: 'Umusaruro wasibwe.' });
});

// Gutumiza umusaruro
app.post('/api/orders', (req, res) => {
  const { produceId, qtyKg, buyerName, buyerPhone, deliveryLocation, payMethod } = req.body;
  const item = produce.find(p => String(p.id) === String(produceId));
  const qty = Number(qtyKg);

  if (!item) return res.json({ success: false, message: 'Umusaruro ntuboneka.' });
  if (!qty || qty < 1 || qty > item.qtyKg) {
    return res.json({ success: false, message: `Ingano igomba kuba hagati ya 1 na ${item.qtyKg} Kg.` });
  }

  item.qtyKg -= qty;
  const total = qty * item.price;
  const ref = 'REF-' + Math.floor(100000 + Math.random() * 900000);
  const isDirect = payMethod === 'direct';

  const order = {
    id: Date.now(),
    ref,
    produce_id: item.id,
    produce_name: `${item.name} (${item.grade || 'Grade A'})`,
    buyer_name: buyerName,
    buyer_phone: buyerPhone,
    delivery_location: deliveryLocation || '',
    qty_kg: qty,
    total,
    pay_method: payMethod,
    pay_status: isDirect ? 'DIRECT' : 'PENDING',
    logistics_status: 'Bitegereje imodoka'
  };

  orders.unshift(order);
  res.json({
    success: true,
    message: isDirect
      ? 'Itegeko ryoherejwe! Muzishyurana n’umuhinzi mu ntoki.'
      : 'Itegeko ryoherejwe! Reba telefone yawe wemeze kwishyura.',
    order,
    ref,
    payment: isDirect ? 'direct' : 'prompt'
  });
});

app.get('/api/orders/:id/status', (req, res) => {
  const order = orders.find(o => String(o.id) === String(req.params.id));
  if (!order) return res.json({ status: 'FAILED' });
  // Kugira ngo igerageza kuri demo ryihute, nyuma yo guhamagarwa kabiri rihinduka PAID
  order.checks = (order.checks || 0) + 1;
  if (order.pay_status === 'PENDING' && order.checks >= 2) {
    order.pay_status = 'PAID';
    order.logistics_status = 'Imaze kwemezwa · Itegereje umushoferi';
  }
  res.json({ status: order.pay_status });
});

app.get('/api/my-orders', (req, res) => {
  const user = getUserFromReq(req);
  if (!user) return res.status(401).json({ success: false, message: 'Banza winjire.' });
  const myIds = new Set(produce.filter(p => p.user_id === user.id).map(p => p.id));
  const mineOrders = orders.filter(o => myIds.has(o.produce_id));
  res.json({ success: true, data: mineOrders.length ? mineOrders : orders });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`AgroMarket Rwanda running on port ${PORT}`));
