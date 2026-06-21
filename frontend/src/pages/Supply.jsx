import { useMemo, useState } from 'react'
import { CheckCircle2, PackagePlus, Plus, Trash2 } from 'lucide-react'
import { api } from '../api/client.js'
import { StatusBadge } from '../components/StatusBadge.jsx'

function createEmptyItem() {
  return { ingredient_id: '', qty: '', unit_price: '' }
}

export function Supply({ ingredients, suppliers, purchaseOrders, refresh }) {
  const [form, setForm] = useState({
    supplier_id: '',
    expected_arrival: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    remark: '',
    items: [createEmptyItem()],
  })
  const [errors, setErrors] = useState({})

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  const updateItem = (index, field, value) => {
    setForm((current) => {
      const nextItems = [...current.items]
      nextItems[index] = { ...nextItems[index], [field]: value }
      return { ...current, items: nextItems }
    })
    setErrors((current) => {
      const nextItemErrors = { ...(current.items || {}) }
      nextItemErrors[`${index}-${field}`] = undefined
      return { ...current, items: nextItemErrors }
    })
  }

  const addItem = () => {
    setForm((current) => ({ ...current, items: [...current.items, createEmptyItem()] }))
  }

  const removeItem = (index) => {
    if (form.items.length <= 1) return
    setForm((current) => {
      const nextItems = current.items.filter((_, i) => i !== index)
      return { ...current, items: nextItems }
    })
    setErrors((current) => {
      const nextItemErrors = { ...(current.items || {}) }
      Object.keys(nextItemErrors).forEach((key) => {
        if (key.startsWith(`${index}-`)) delete nextItemErrors[key]
      })
      return { ...current, items: nextItemErrors }
    })
  }

  const totalAmount = useMemo(() => {
    let total = 0
    for (const item of form.items) {
      const qty = Number(item.qty)
      const price = Number(item.unit_price)
      if (qty > 0 && price > 0) {
        total += qty * price
      }
    }
    return Math.round(total * 100) / 100
  }, [form.items])

  const validateForm = () => {
    const nextErrors = {}
    const itemErrors = {}
    let hasError = false

    if (!form.supplier_id) {
      nextErrors.supplier_id = '请选择供应商'
      hasError = true
    }
    if (!form.expected_arrival) {
      nextErrors.expected_arrival = '请选择预计到货日期'
      hasError = true
    }

    form.items.forEach((item, index) => {
      if (!item.ingredient_id) {
        itemErrors[`${index}-ingredient_id`] = '请选择原料'
        hasError = true
      }
      const qty = Number(item.qty)
      if (!item.qty || isNaN(qty) || qty <= 0) {
        itemErrors[`${index}-qty`] = '数量必须大于0'
        hasError = true
      }
      const price = Number(item.unit_price)
      if (!item.unit_price || isNaN(price) || price <= 0) {
        itemErrors[`${index}-unit_price`] = '单价必须大于0'
        hasError = true
      }
    })

    if (Object.keys(itemErrors).length > 0) {
      nextErrors.items = itemErrors
    }

    setErrors(nextErrors)
    return !hasError
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validateForm()) return

    const items = form.items.map((item) => ({
      ingredient_id: item.ingredient_id,
      qty: Number(item.qty),
      unit_price: Number(item.unit_price),
    }))

    await api.createPurchaseOrder({
      supplier_id: form.supplier_id,
      expected_arrival: form.expected_arrival,
      remark: form.remark,
      items,
    })
    setForm({
      supplier_id: '',
      expected_arrival: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      remark: '',
      items: [createEmptyItem()],
    })
    setErrors({})
    refresh()
  }

  const receive = async (order) => {
    await api.updatePurchaseStatus(order.id, 'received')
    refresh()
  }

  const getIngredientUnit = (ingredientId) => {
    return ingredients.find((item) => item.id === ingredientId)?.unit || ''
  }

  const getItemError = (index, field) => errors.items?.[`${index}-${field}`]

  return (
    <div className="page-grid">
      <section className="panel">
        <div className="section-title">
          <h2>原料库存</h2>
          <span>{ingredients.length} 项</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>原料</th>
                <th>分类</th>
                <th>库存</th>
                <th>安全库存</th>
                <th>均价</th>
              </tr>
            </thead>
            <tbody>
              {ingredients.map((item) => (
                <tr key={item.id} className={item.stock_qty <= item.safety_stock ? 'warning-row' : ''}>
                  <td><strong>{item.name}</strong></td>
                  <td>{item.category}</td>
                  <td>{item.stock_qty}{item.unit}</td>
                  <td>{item.safety_stock}{item.unit}</td>
                  <td>¥{item.avg_price}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="two-column compact">
        <section className="panel">
          <div className="section-title">
            <h2>采购单</h2>
            <span>{purchaseOrders.length} 单</span>
          </div>
          <div className="list">
            {purchaseOrders.map((order) => (
              <div className="order-row" key={order.id}>
                <div>
                  <strong>{order.id}</strong>
                  <span>{suppliers.find((item) => item.id === order.supplier_id)?.name} · 到货 {order.expected_arrival}</span>
                  <small>{order.remark || '无备注'}</small>
                </div>
                <div className="order-side">
                  <b>¥{order.total_amount}</b>
                  <StatusBadge value={order.status} />
                  {order.status !== 'received' && (
                    <button type="button" onClick={() => receive(order)}>
                      <CheckCircle2 size={15} />
                      入库
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel side-panel">
          <div className="section-title">
            <h2>新建采购</h2>
            <PackagePlus size={18} />
          </div>
          <form className="form" onSubmit={submit}>
            <label>
              供应商
              <select value={form.supplier_id} onChange={(event) => updateField('supplier_id', event.target.value)} required>
                <option value="">选择供应商</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                ))}
              </select>
              {errors.supplier_id && <small className="field-error">{errors.supplier_id}</small>}
            </label>

            <div className="items-section">
              <div className="items-header">
                <span className="items-label">采购明细</span>
                <button type="button" className="icon-button labeled" onClick={addItem}>
                  <Plus size={14} />
                  添加明细
                </button>
              </div>
              {form.items.map((item, index) => (
                <div className="item-card" key={index}>
                  <div className="item-card-header">
                    <strong>明细 {index + 1}</strong>
                    {form.items.length > 1 && (
                      <button type="button" className="icon-only danger" onClick={() => removeItem(index)} title="删除">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <label>
                    原料
                    <select value={item.ingredient_id} onChange={(event) => updateItem(index, 'ingredient_id', event.target.value)} required>
                      <option value="">选择原料</option>
                      {ingredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>{ing.name}</option>
                      ))}
                    </select>
                    {getItemError(index, 'ingredient_id') && <small className="field-error">{getItemError(index, 'ingredient_id')}</small>}
                  </label>
                  <div className="form-grid">
                    <label>
                      数量{getIngredientUnit(item.ingredient_id) ? `(${getIngredientUnit(item.ingredient_id)})` : ''}
                      <input
                        type="number"
                        step="any"
                        value={item.qty}
                        onChange={(event) => updateItem(index, 'qty', event.target.value)}
                        required
                      />
                      {getItemError(index, 'qty') && <small className="field-error">{getItemError(index, 'qty')}</small>}
                    </label>
                    <label>
                      单价(¥)
                      <input
                        type="number"
                        step="any"
                        value={item.unit_price}
                        onChange={(event) => updateItem(index, 'unit_price', event.target.value)}
                        required
                      />
                      {getItemError(index, 'unit_price') && <small className="field-error">{getItemError(index, 'unit_price')}</small>}
                    </label>
                  </div>
                  <div className="item-subtotal">
                    小计: ¥{Number(item.qty) > 0 && Number(item.unit_price) > 0
                      ? (Number(item.qty) * Number(item.unit_price)).toFixed(2)
                      : '0.00'}
                  </div>
                </div>
              ))}
            </div>

            <div className="total-section">
              <span>合计金额</span>
              <b className="total-amount">¥{totalAmount.toFixed(2)}</b>
            </div>

            <label>
              预计到货
              <input type="date" value={form.expected_arrival} onChange={(event) => updateField('expected_arrival', event.target.value)} required />
              {errors.expected_arrival && <small className="field-error">{errors.expected_arrival}</small>}
            </label>
            <label>
              备注
              <textarea rows="3" value={form.remark} onChange={(event) => updateField('remark', event.target.value)} />
            </label>
            <button className="primary" type="submit">
              <PackagePlus size={16} />
              <span>提交采购</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}
