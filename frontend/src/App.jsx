import { useEffect, useState } from 'react'

const API = 'http://localhost:3000/api'

export default function App() {
  const [products, setProducts] = useState([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [qty, setQty] = useState({})
  const [confirmId, setConfirmId] = useState(null)
  const [form, setForm] = useState({ name: '', price: '', quantity: '', min_stock: '5' })

  const load = async () => {
    try {
      const res = await fetch(`${API}/products?t=${Date.now()}`, { cache: 'no-store' })
      setProducts(await res.json())
      setError('')
    } catch {
      setError("Impossible de joindre l'API. Le serveur est-il lancé ?")
    }
  }

  useEffect(() => {
    load()
  }, [])

  const call = async (url, method, body) => {
    try {
      const res = await fetch(`${API}${url}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
      })
      const data = res.status === 204 ? null : await res.json()
      if (!res.ok) {
        setNotice('')
        setMessage((data && data.error) || 'Erreur')
        return { ok: false, data: null }
      }
      setMessage('')
      return { ok: true, data }
    } catch {
      setNotice('')
      setMessage("Impossible de joindre l'API. Le serveur est-il lancé ?")
      return { ok: false, data: null }
    }
  }

  const addProduct = async (e) => {
    e.preventDefault()
    const r = await call('/products', 'POST', {
      name: form.name,
      price: Number(form.price) || 0,
      quantity: parseInt(form.quantity) || 0,
      min_stock: parseInt(form.min_stock) || 5,
    })
    if (r.ok) {
      setNotice(`Produit « ${r.data.name} » ajouté.`)
      setForm({ name: '', price: '', quantity: '', min_stock: '5' })
      await load()
    }
  }

  const move = async (id, type) => {
    const q = parseInt(qty[id] ?? 1)
    if (!q || q <= 0) {
      setNotice('')
      setMessage('Entre une quantité valide (nombre positif).')
      return
    }
    const before = products.find((p) => p.id === id)
    const r = await call(`/products/${id}/movements`, 'POST', { type, quantity: q })
    if (r.ok) {
      setNotice(
        `${r.data.product.name} : ${before ? before.quantity : '?'} → ${r.data.product.quantity}`
      )
      await load()
    }
  }

  const remove = async (id) => {
    if (confirmId !== id) {
      setConfirmId(id)
      return
    }
    setConfirmId(null)
    const r = await call(`/products/${id}`, 'DELETE')
    if (r.ok) {
      setNotice('Produit supprimé.')
      await load()
    }
  }

  return (
    <div className="app">
      <h1>ministock</h1>
      <p className="sub">Gestion des produits et des stocks</p>

      {error && <p className="error">{error}</p>}
      {message && <p className="msg">{message}</p>}
      {notice && <p className="ok">{notice}</p>}

      <form className="add" onSubmit={addProduct}>
        <input
          placeholder="Nom du produit"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <input
          type="number"
          min="0"
          placeholder="Prix"
          value={form.price}
          onChange={(e) => setForm({ ...form, price: e.target.value })}
        />
        <input
          type="number"
          min="0"
          placeholder="Quantité"
          value={form.quantity}
          onChange={(e) => setForm({ ...form, quantity: e.target.value })}
        />
        <input
          type="number"
          min="0"
          placeholder="Seuil d'alerte"
          value={form.min_stock}
          onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
        />
        <button type="submit">Ajouter</button>
      </form>

      <table>
        <thead>
          <tr>
            <th>Produit</th>
            <th>Prix</th>
            <th>Stock</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {products.length === 0 && (
            <tr>
              <td colSpan="4" className="empty">Aucun produit pour l'instant.</td>
            </tr>
          )}
          {products.map((p) => (
            <tr key={p.id} className={p.quantity <= p.min_stock ? 'low' : ''}>
              <td>{p.name}</td>
              <td>{p.price} F</td>
              <td>
                {p.quantity}
                {p.quantity <= p.min_stock && <span className="badge">Stock bas</span>}
              </td>
              <td className="actions">
                <input
                  className="qty"
                  type="number"
                  min="1"
                  value={qty[p.id] ?? 1}
                  onChange={(e) => setQty({ ...qty, [p.id]: e.target.value })}
                />
                <button onClick={() => move(p.id, 'IN')}>+ Entrée</button>
                <button onClick={() => move(p.id, 'OUT')}>− Sortie</button>
                <button
                  className={confirmId === p.id ? 'del warn' : 'del'}
                  onClick={() => remove(p.id)}
                  onBlur={() => setConfirmId(null)}
                >
                  {confirmId === p.id ? 'Confirmer ?' : 'Supprimer'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}