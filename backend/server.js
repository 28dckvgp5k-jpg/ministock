const express = require('express');
const cors = require('cors');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

const getProduct = (id) =>
  db.prepare('SELECT * FROM products WHERE id = ?').get(id);

// Liste des produits
app.get('/api/products', (req, res) => {
  res.json(db.prepare('SELECT * FROM products ORDER BY name').all());
});

// Produits en stock bas
app.get('/api/products/low-stock', (req, res) => {
  res.json(
    db.prepare('SELECT * FROM products WHERE quantity <= min_stock ORDER BY quantity').all()
  );
});

// Ajouter un produit
app.post('/api/products', (req, res) => {
  const { name, sku = null, price = 0, quantity = 0, min_stock = 5 } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Le nom est obligatoire' });
  }
  try {
    const r = db
      .prepare('INSERT INTO products (name, sku, price, quantity, min_stock) VALUES (?, ?, ?, ?, ?)')
      .run(String(name).trim(), sku, price, quantity, min_stock);
    res.status(201).json(getProduct(Number(r.lastInsertRowid)));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'Ce SKU existe déjà' });
    }
    res.status(500).json({ error: e.message });
  }
});

// Modifier un produit
app.put('/api/products/:id', (req, res) => {
  const p = getProduct(req.params.id);
  if (!p) return res.status(404).json({ error: 'Produit introuvable' });
  const { name = p.name, sku = p.sku, price = p.price, min_stock = p.min_stock } = req.body;
  try {
    db.prepare('UPDATE products SET name = ?, sku = ?, price = ?, min_stock = ? WHERE id = ?')
      .run(name, sku, price, min_stock, p.id);
    res.json(getProduct(p.id));
  } catch (e) {
    res.status(409).json({ error: e.message });
  }
});

// Supprimer un produit
app.delete('/api/products/:id', (req, res) => {
  const r = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  if (r.changes === 0) return res.status(404).json({ error: 'Produit introuvable' });
  res.status(204).end();
});

// Entrée / sortie de stock
app.post('/api/products/:id/movements', (req, res) => {
  const p = getProduct(req.params.id);
  if (!p) return res.status(404).json({ error: 'Produit introuvable' });

  const { type, quantity } = req.body;
  if (!['IN', 'OUT'].includes(type)) {
    return res.status(400).json({ error: "type doit être 'IN' ou 'OUT'" });
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ error: 'quantity doit être un entier positif' });
  }
  if (type === 'OUT' && quantity > p.quantity) {
    return res.status(400).json({ error: `Stock insuffisant (disponible : ${p.quantity})` });
  }

  const delta = type === 'IN' ? quantity : -quantity;
  try {
    db.exec('BEGIN');
    db.prepare('UPDATE products SET quantity = quantity + ? WHERE id = ?').run(delta, p.id);
    db.prepare('INSERT INTO stock_movements (product_id, type, quantity) VALUES (?, ?, ?)')
      .run(p.id, type, quantity);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: e.message });
  }

  const updated = getProduct(p.id);
  res.status(201).json({ product: updated, low_stock: updated.quantity <= updated.min_stock });
});

// Historique des mouvements
app.get('/api/movements', (req, res) => {
  res.json(
    db.prepare(`
      SELECT m.*, p.name AS product_name
      FROM stock_movements m JOIN products p ON p.id = m.product_id
      ORDER BY m.id DESC LIMIT 100
    `).all()
  );
});

const PORT = 3000;
app.listen(PORT, () => console.log(`API ministock sur http://localhost:${PORT}`));