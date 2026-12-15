// ===================== SUPABASE =====================
const SUPABASE_URL = 'https://mwzkhjnzvfhcarnifgxa.supabase.co'
const SUPABASE_KEY = 'sb_publishable_4Lrj5afQdnT9v5tTCP942g_KEpJfU5D'
const _supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)

// ===================== STATE =====================
let STATE = {
  products: [], sales: [], expenses: [],
  tempImgs: [],
  editingProductId: null,
  authReady: false,
}

// ===================== BOOT =====================
document.addEventListener('DOMContentLoaded', async () => {
  // Corrige altura no Safari iOS
  document.documentElement.style.setProperty('--vh', `${window.innerHeight * 0.01}px`)
  window.addEventListener('resize', () => {
    document.documentElement.style.setProperty('--vh', `${window.innerHeight * 0.01}px`)
  })

  // Fecha modais ao clicar fora
  document.querySelectorAll('.modal-overlay').forEach(o => {
    o.addEventListener('click', e => { if (e.target === o) o.classList.remove('active') })
  })

  // Reage a login/logout/expiração de sessão
  _supabase.auth.onAuthStateChange((event, session) => {
    if (session) {
      if (!STATE.authReady) { STATE.authReady = true; entrarNoApp() }
      return
    }
    const wasReady = STATE.authReady
    STATE.authReady = false
    resetAppToLogin(event === 'SIGNED_OUT')
    if (!wasReady && event !== 'SIGNED_OUT') {
      document.getElementById('page-login').style.display = 'flex'
    }
  })

  // Verifica sessão ativa
  const { data: { session } } = await _supabase.auth.getSession()
  if (session && !STATE.authReady) { STATE.authReady = true; entrarNoApp() }
  else if (!session) document.getElementById('page-login').style.display = 'flex'
})

// ===================== AUTH =====================
async function doLogin() {
  const email = document.getElementById('login-user').value.trim()
  const pass = document.getElementById('login-pass').value
  if (!email || !pass) { toast('Preencha e-mail e senha', 'error'); return }

  await withButtonLoading('login-btn', 'Entrando...', async () => {
    const { error } = await _supabase.auth.signInWithPassword({ email, password: pass })
    if (error) {
      toast('E-mail ou senha incorretos', 'error')
      return
    }
    // onAuthStateChange cuida da entrada no app
  })
}

async function doLogout() {
  await _supabase.auth.signOut()
  resetAppToLogin(true)
}

function resetAppToLogin(manual = false) {
  STATE.products = []
  STATE.sales = []
  STATE.expenses = []
  STATE.tempImgs = []
  STATE.editingProductId = null
  STATE.authReady = false
  document.getElementById('app').style.display = 'none'
  document.getElementById('page-login').style.display = 'flex'
  document.getElementById('login-pass').value = ''
  if (!manual) toast('Sessão encerrada. Faça login novamente.', 'error')
}

function entrarNoApp() {
  document.getElementById('page-login').style.display = 'none'
  document.getElementById('app').style.display = 'flex'
  document.querySelector('.sidebar').style.display = ''
  document.querySelector('.main').style.marginLeft = ''
  showPage('dashboard')
  toast('Bem-vindo! 👋', 'success')
}

// ===================== NAVIGATION =====================
async function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'))
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'))
  const pg = document.getElementById('page-' + name)
  if (pg) pg.classList.add('active')
  const nav = document.querySelector(`[data-page="${name}"]`)
  if (nav) nav.classList.add('active')

  try {
    if (name === 'dashboard') {
      await carregarProdutos()
      renderDashRecent()
      await updateStats()
    } else if (name === 'products') {
      await carregarProdutos()
      renderProducts()
    } else if (name === 'sales') {
      await carregarSales()
      renderSales()
    } else if (name === 'expenses') {
      await carregarExpenses()
      renderExpenses()
    }
  } catch (error) {
    console.error(error)
    toast('Não foi possível carregar os dados desta tela.', 'error')
  }
}

// ===================== TOAST =====================
function toast(msg, type = '') {
  const c = document.getElementById('toast-container')
  const t = document.createElement('div')
  t.className = 'toast ' + type
  t.textContent = msg
  c.appendChild(t)
  setTimeout(() => t.remove(), 3200)
}

// ===================== MODALS =====================
function openModal(id) { document.getElementById(id).classList.add('active') }
function closeModal(id) { document.getElementById(id).classList.remove('active') }

async function withButtonLoading(buttonId, loadingText, fn) {
  const btn = document.getElementById(buttonId)
  if (btn?.dataset.loading === '1') return
  const original = btn ? btn.textContent : ''
  if (btn) { btn.dataset.loading = '1'; btn.disabled = true; btn.textContent = loadingText }
  try {
    return await fn()
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = original; delete btn.dataset.loading }
  }
}

// ===================== BANCO DE DADOS =====================
async function carregarProdutos() {
  const { data, error } = await _supabase
    .from('produtos')
    .select('*')
    .eq('vendido', false)
    .order('criado_em', { ascending: false })
  if (error) { toast('Erro ao carregar produtos', 'error'); return }
  STATE.products = await Promise.all((data || []).map(async product => ({
    ...product,
    fotos: await Promise.all((product.fotos || []).map(resolverFotoProduto)),
  })))
}

async function carregarSales() {
  const { data, error } = await _supabase.from('vendas').select('*').order('vendido_em', { ascending: false })
  if (error) { toast('Não foi possível carregar o histórico de vendas', 'error'); return }
  STATE.sales = data || []
}

async function carregarExpenses() {
  const { data, error } = await _supabase.from('despesas').select('*').order('data', { ascending: false })
  if (error) { toast('Não foi possível carregar despesas. Confira se a migração do banco foi aplicada.', 'error'); return }
  STATE.expenses = data || []
}

// ===================== IMAGES =====================
async function handleImgs(e) {
  const files = Array.from(e.target.files || [])
  for (const file of files) {
    try {
      STATE.tempImgs.push(await prepararImagem(file))
      renderImgPreview()
    } catch (error) {
      console.error(error)
      toast('Não foi possível processar uma das imagens.', 'error')
    }
  }
  e.target.value = ''
}

function carregarImagem(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Falha ao carregar imagem'))
    img.src = src
  })
}

async function prepararImagem(file) {
  if (!String(file.type || '').startsWith('image/')) throw new Error('Arquivo inválido')
  const dataUrl = await new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = ev => resolve(String(ev.target?.result || ''))
    r.onerror = () => reject(new Error('Falha ao ler imagem'))
    r.readAsDataURL(file)
  })

  // GIF mantém o arquivo original (pode ser animado). Demais formatos são otimizados.
  if (file.type === 'image/gif') return dataUrl

  const img = await carregarImagem(dataUrl)
  const maxSide = 1600
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * scale))
  const height = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return dataUrl
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0, width, height)

  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
  const quality = type === 'image/jpeg' ? 0.82 : undefined
  return canvas.toDataURL(type, quality)
}

async function persistImages(images, folder) {
  const persisted = []
  for (const image of images) {
    if (!String(image).startsWith('data:image/')) {
      persisted.push(caminhoImagem(image) || image)
      continue
    }
    const blob = await (await fetch(image)).blob()
    const ext = ({ 'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp', 'image/gif':'gif' })[blob.type]
    if (!ext) throw new Error('Formato de imagem não aceito')
    const path = `${folder}/${crypto.randomUUID()}.${ext}`
    const { error } = await _supabase.storage.from('imagens-loja').upload(path, blob, { contentType: blob.type, upsert: false })
    if (error) throw error
    persisted.push(path)
  }
  return persisted
}

function caminhoImagem(reference) {
  const value = String(reference || '')
  if (!value.startsWith('https://')) return value
  try {
    const path = new URL(value).pathname
    const marker = '/storage/v1/object/'
    const markerIndex = path.indexOf(marker)
    if (markerIndex < 0) return null
    const bucketStart = path.indexOf('/imagens-loja/', markerIndex)
    return bucketStart < 0 ? null : decodeURIComponent(path.slice(bucketStart + '/imagens-loja/'.length))
  } catch {
    return null
  }
}

async function resolverFotoProduto(reference) {
  const path = caminhoImagem(reference)
  if (!path) return reference
  const { data, error } = await _supabase.storage.from('imagens-loja').createSignedUrl(path, 3600)
  return error ? '' : data.signedUrl
}

function renderImgPreview() {
  document.getElementById('img-preview-list').innerHTML =
    STATE.tempImgs.map((src, i) => `<div class="img-thumb-wrap"><img class="img-thumb" src="${safeImage(src)}" title="Foto ${i + 1}"><button type="button" onclick="removeProductImage(${i})" aria-label="Remover foto">×</button></div>`).join('')
}

function removeProductImage(index) { STATE.tempImgs.splice(index, 1); renderImgPreview() }

// ===================== PRODUCTS =====================
function openProductModal() {
  STATE.tempImgs = []
  STATE.editingProductId = null
  document.getElementById('modal-product-title').textContent = 'Novo Produto'
  document.getElementById('product-id').value = ''
    ;['p-name', 'p-cost', 'p-price', 'p-desc'].forEach(id => document.getElementById(id).value = '')
  document.getElementById('img-preview-list').innerHTML = ''
  openModal('modal-product')
}

async function saveProduct() {
  const nome = document.getElementById('p-name').value.trim()
  const custo = parseFloat(document.getElementById('p-cost').value)
  const preco = parseFloat(document.getElementById('p-price').value)
  const descricao = document.getElementById('p-desc').value.trim()

  if (!nome || !Number.isFinite(custo) || !Number.isFinite(preco) || custo < 0 || preco <= 0) {
    toast('Preencha todos os campos obrigatórios (*)', 'error'); return
  }
  if (preco < custo && !confirm('O preço de venda está abaixo do custo. Deseja continuar?')) return
  if (STATE.tempImgs.length === 0 && !STATE.editingProductId) {
    toast('Adicione ao menos uma foto!', 'error'); return
  }

  const editId = document.getElementById('product-id').value
  await withButtonLoading('product-save-btn', 'Salvando...', async () => {
    let fotos
    try { fotos = await persistImages(STATE.tempImgs, 'produtos') }
    catch (error) { console.error(error); toast('Não foi possível enviar as fotos. Confira o bucket de imagens no Supabase.', 'error'); return }

    if (editId) {
      const atualizacao = { nome, custo, preco, descricao }
      if (STATE.tempImgs.length) atualizacao.fotos = fotos
      const { error } = await _supabase.from('produtos').update(atualizacao).eq('id', editId)
      if (error) { toast('Erro ao atualizar produto', 'error'); return }
      toast('Produto atualizado!', 'success')
    } else {
      const { error } = await _supabase.from('produtos').insert({
        nome, custo, preco, descricao, fotos, vendido: false
      })
      if (error) { toast('Erro ao cadastrar produto', 'error'); return }
      toast('Produto cadastrado! 🎉', 'success')
    }

    STATE.tempImgs = []
    closeModal('modal-product')
    await carregarProdutos()
    renderProducts()
    renderDashRecent()
    await updateStats()
  })
}

function editProduct(id) {
  const p = STATE.products.find(x => x.id === id)
  if (!p) return
  STATE.editingProductId = id
  STATE.tempImgs = [...(p.fotos || [])]
  document.getElementById('modal-product-title').textContent = 'Editar Produto'
  document.getElementById('product-id').value = id
  document.getElementById('p-name').value = p.nome
  document.getElementById('p-cost').value = p.custo
  document.getElementById('p-price').value = p.preco
  document.getElementById('p-desc').value = p.descricao || ''
  renderImgPreview()
  openModal('modal-product')
}

async function deleteProduct(id) {
  if (!confirm('Excluir produto?')) return
  const { error } = await _supabase.from('produtos').delete().eq('id', id)
  if (error) { toast('Erro ao excluir produto', 'error'); return }
  await carregarProdutos()
  renderProducts()
  updateStats()
  toast('Produto excluído')
}

function openSellModal(id) {
  const p = STATE.products.find(x => x.id === id)
  if (!p) return
  document.getElementById('sell-product-id').value = id
  document.getElementById('sell-final-price').value = p.preco
  openModal('modal-sell')
}

async function confirmSell() {
  const id = document.getElementById('sell-product-id').value
  const precoVenda = parseFloat(document.getElementById('sell-final-price').value)
  const p = STATE.products.find(x => x.id === id)
  if (!p) return

  if (!Number.isFinite(precoVenda) || precoVenda <= 0) { toast('Informe um preço final válido', 'error'); return }
  if (precoVenda < Number(p.custo) && !confirm('O preço final ficou abaixo do custo. Registrar mesmo assim?')) return

  await withButtonLoading('sell-confirm-btn', 'Registrando...', async () => {
    const { data: venda, error } = await _supabase.rpc('registrar_venda', { p_produto_id: id, p_preco_venda: precoVenda })
    if (error) { console.error(error); toast('Não foi possível registrar a venda. Confira se a migração foi aplicada.', 'error'); return }
    const lucro = Number(venda?.lucro ?? (precoVenda - Number(p.custo)))

    closeModal('modal-sell')
    await carregarProdutos()
    renderProducts()
    renderDashRecent()
    await updateStats()
    toast(`Venda registrada! Lucro: R$ ${lucro.toFixed(2)} 💰`, 'success')
  })
}

// ===================== RENDER =====================
function getAvailableProducts() { return STATE.products.filter(p => !p.vendido) }

function getFilteredProducts(searchId) {
  const q = (document.getElementById(searchId)?.value || '').toLowerCase()
  return getAvailableProducts().filter(p =>
    !q || p.nome.toLowerCase().includes(q) || (p.descricao || '').toLowerCase().includes(q)
  )
}

function productCard(p) {
  const img = p.fotos && p.fotos[0] ? `<img src="${safeImage(p.fotos[0])}" alt="${escapeHTML(p.nome)}">` : `<span>🛋️</span>`
  const adminBtns = `
    <button class="btn btn-ghost btn-sm" onclick="viewProductDetail('${p.id}')">👁️ Ver</button>
    <button class="btn btn-ghost btn-sm" onclick="editProduct('${p.id}')">✏️ Editar</button>
    <button class="btn btn-success btn-sm" onclick="openSellModal('${p.id}')">✅ Vendido</button>
    <button class="btn btn-danger btn-sm" onclick="deleteProduct('${p.id}')">🗑️</button>
  `
  return `
    <div class="product-card">
      <div class="product-img">${img}</div>
      <div class="product-body">
        <div class="product-badges">
          <span class="badge badge-available">Disponível</span>
        </div>
        <div class="product-name">${escapeHTML(p.nome)}</div>
        <div class="product-price">${moeda(p.preco)}</div>
        ${p.descricao ? `<div class="product-desc">${escapeHTML(p.descricao.substring(0, 80))}${p.descricao.length > 80 ? '...' : ''}</div>` : ''}
        <div style="font-size:12px;color:var(--text2);margin-top:6px;">Pago: ${moeda(p.custo)} | Lucro previsto: <b style="color:var(--success)">${moeda(p.preco - p.custo)}</b></div>
        <div class="product-actions">${adminBtns}</div>
      </div>
    </div>`
}

function renderProducts() {
  const list = getFilteredProducts('search-products')
  const el = document.getElementById('products-list')
  el.innerHTML = list.length ? list.map(productCard).join('') :
    '<div class="empty-state"><div class="icon">📦</div><p>Nenhum produto encontrado</p></div>'
}

function renderDashRecent() {
  const el = document.getElementById('dash-recent')
  const list = getAvailableProducts().slice(0, 6)
  el.innerHTML = list.length ? list.map(productCard).join('') :
    '<div class="empty-state"><div class="icon">📦</div><p>Nenhum produto cadastrado ainda</p></div>'
}

// ===================== STATS =====================
async function updateStats() {
  const avail = getAvailableProducts()
  const invested = avail.reduce((a, p) => a + Number(p.custo || 0), 0)
  const [salesResult, expensesResult] = await Promise.all([
    _supabase.from('vendas').select('preco_venda,lucro').eq('anulada', false)
      .gte('vendido_em', inicioDoMes()).lte('vendido_em', fimDoMes()),
    _supabase.from('despesas').select('valor').gte('data', dataInicioDoMes()).lte('data', dataFimDoMes())
  ])

  document.getElementById('stat-available').textContent = avail.length
  document.getElementById('stat-invested').textContent = moeda(invested)
  if (salesResult.error || expensesResult.error) { console.error(salesResult.error || expensesResult.error); toast('Não foi possível carregar o resumo financeiro completo', 'error'); return }
  const sales = salesResult.data || []
  const expenses = expensesResult.data || []
  const receita = sales.reduce((n, x) => n + Number(x.preco_venda || 0), 0)
  const lucroBruto = sales.reduce((n, x) => n + Number(x.lucro || 0), 0)
  const totalDespesas = expenses.reduce((n, x) => n + Number(x.valor || 0), 0)
  const resultado = lucroBruto - totalDespesas

  document.getElementById('stat-sold-count').textContent = sales.length
  document.getElementById('stat-revenue').textContent = moeda(receita)
  document.getElementById('stat-profit').textContent = moeda(lucroBruto)
  document.getElementById('stat-expenses').textContent = moeda(totalDespesas)
  const netEl = document.getElementById('stat-net')
  netEl.textContent = moeda(resultado)
  netEl.classList.toggle('profit-positive', resultado >= 0)
  netEl.classList.toggle('profit-negative', resultado < 0)
}

function inicioDoMes() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString() }
function fimDoMes() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59).toISOString() }
function dataLocal(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
function dataInicioDoMes() { const d = new Date(); return dataLocal(new Date(d.getFullYear(), d.getMonth(), 1)) }
function dataFimDoMes() { const d = new Date(); return dataLocal(new Date(d.getFullYear(), d.getMonth() + 1, 0)) }
function hojeLocal() { return dataLocal(new Date()) }
function moeda(v) { return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) }
function escapeHTML(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])) }
function safeImage(src) { const s = String(src || ''); return /^(https:\/\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(s) ? escapeHTML(s) : '' }

function tableHTML(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers.map(h => `<th>${escapeHTML(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`
}

function renderSales() {
  const rows = STATE.sales.map(s => `<tr class="${s.anulada ? 'sale-cancelled' : ''}"><td>${escapeHTML(new Date(s.vendido_em).toLocaleDateString('pt-BR'))}</td><td>${escapeHTML(s.nome_produto)}${s.anulada ? ' (ANULADA)' : ''}</td><td>${moeda(s.custo)}</td><td>${moeda(s.preco_venda)}</td><td class="${Number(s.lucro) >= 0 ? 'profit-positive' : 'profit-negative'}">${moeda(s.lucro)}</td><td>${s.anulada ? '—' : `<button class="btn btn-danger btn-sm" onclick="annulSale('${escapeHTML(s.id)}')">Anular</button>`}</td></tr>`).join('')
  document.getElementById('sales-list').innerHTML = rows ? tableHTML(['Data','Produto','Custo','Venda','Lucro bruto','Ação'], rows) : '<div class="empty-state">Nenhuma venda registrada ainda.</div>'
}

async function annulSale(id) {
  if (!confirm('Anular esta venda? O produto voltará ao estoque e a venda ficará marcada no histórico.')) return
  const { error } = await _supabase.rpc('anular_venda', { p_venda_id: id })
  if (error) { console.error(error); toast('Não foi possível anular a venda. Confira se a migração foi aplicada.', 'error'); return }
  await carregarSales(); await carregarProdutos(); renderSales(); renderProducts(); renderDashRecent(); await updateStats()
  toast('Venda anulada e produto devolvido ao estoque', 'success')
}

function renderExpenses() {
  const rows = STATE.expenses.map(e => `<tr><td>${escapeHTML(new Date(`${e.data}T00:00:00`).toLocaleDateString('pt-BR'))}</td><td>${escapeHTML(e.descricao)}</td><td>${moeda(e.valor)}</td><td><button class="btn btn-ghost btn-sm" onclick="editExpense('${e.id}')">Editar</button></td></tr>`).join('')
  document.getElementById('expenses-list').innerHTML = rows ? tableHTML(['Data','Descrição','Valor','Ação'], rows) : '<div class="empty-state">Nenhuma despesa registrada ainda.</div>'
}

function openExpenseModal() {
  document.getElementById('expense-id').value = ''
  document.getElementById('expense-modal-title').textContent = 'Registrar despesa'
  document.getElementById('expense-description').value = ''
  document.getElementById('expense-amount').value = ''
  document.getElementById('expense-date').value = hojeLocal()
  openModal('modal-expense')
}

function editExpense(id) {
  const expense = STATE.expenses.find(item => String(item.id) === String(id))
  if (!expense) return
  document.getElementById('expense-id').value = expense.id
  document.getElementById('expense-modal-title').textContent = 'Editar despesa'
  document.getElementById('expense-description').value = expense.descricao
  document.getElementById('expense-amount').value = expense.valor
  document.getElementById('expense-date').value = expense.data
  openModal('modal-expense')
}

async function saveExpense() {
  const descricao = document.getElementById('expense-description').value.trim()
  const valor = Number(document.getElementById('expense-amount').value)
  const data = document.getElementById('expense-date').value || hojeLocal()
  const id = document.getElementById('expense-id').value
  if (!descricao || !Number.isFinite(valor) || valor <= 0) { toast('Informe descrição e valor válido', 'error'); return }
  await withButtonLoading('expense-save-btn', 'Salvando...', async () => {
    const query = id
      ? _supabase.from('despesas').update({ descricao, valor, data }).eq('id', id)
      : _supabase.from('despesas').insert({ descricao, valor, data })
    const { error } = await query
    if (error) { console.error(error); toast('Não foi possível salvar. Confira se a migração do banco foi aplicada.', 'error'); return }
    closeModal('modal-expense')
    await carregarExpenses(); renderExpenses(); await updateStats()
    toast(id ? 'Despesa atualizada' : 'Despesa registrada', 'success')
  })
}

function exportCsv(kind) {
  const rows = kind === 'sales' ? STATE.sales.map(s => [s.vendido_em, s.nome_produto, s.custo, s.preco_venda, s.lucro, s.anulada ? 'ANULADA' : 'Ativa']) : STATE.expenses.map(e => [e.data, e.descricao, e.valor])
  const headers = kind === 'sales' ? ['Data','Produto','Custo','Venda','Lucro','Status'] : ['Data','Descrição','Valor']
  const csv = [headers, ...rows].map(row => row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n')
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); a.download = `${kind}-${new Date().toISOString().slice(0,10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

// ===================== DETAIL =====================
async function viewProductDetail(id) {
  const p = STATE.products.find(x => x.id === id)
  if (!p) return
  const imgs = (p.fotos || []).map(src => `<img src="${safeImage(src)}" style="width:100px;height:80px;object-fit:cover;border-radius:8px;">`).join('')

  document.getElementById('modal-detail-content').innerHTML = `
    <h2 style="font-family:'Playfair Display',serif;color:var(--wood-dark);">${escapeHTML(p.nome)}</h2>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0;">${imgs}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0;">
      <div><b>Valor pago:</b> ${moeda(p.custo)}</div>
      <div><b>Preço de venda:</b> ${moeda(p.preco)}</div>
      <div><b>Lucro previsto:</b> <span style="color:var(--success);font-weight:700">${moeda(p.preco - p.custo)}</span></div>
      <div><b>Cadastrado:</b> ${new Date(p.criado_em).toLocaleDateString('pt-BR')}</div>
    </div>
    ${p.descricao ? `<div style="background:var(--bg);padding:12px;border-radius:8px;font-size:14px;color:var(--text2);margin-bottom:16px;">${escapeHTML(p.descricao)}</div>` : ''}
  `
  openModal('modal-detail')
}
