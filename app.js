/* =============================================================
   CertFolio: a page to show off your certificates and badges.

   How the code is organised:
   1. All your information lives in one object called `data`.
   2. When something changes, we update `data`, call save(),
      and then call render().
   3. render() rebuilds the page from `data`.

   Everything is stored in the browser (localStorage).
   ============================================================= */


/* ---------- 1. Settings ---------- */

const STORAGE_KEY = 'certfolio:v1';      // where the data is kept in localStorage
const THEME_KEY = 'certfolio:theme';     // where the light/dark choice is kept
const EXPIRING_SOON_DAYS = 60;           // "expiring soon" means within this many days
const MAX_IMAGE_SIZE = 900;              // uploaded images are shrunk to this size (in pixels)

// pdf.js is a free library that can read PDF files. We only download it
// the first time someone uploads a PDF.
const PDFJS_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';


/* ---------- 2. The app's state ---------- */

// Everything we save: your profile and the list of certificates/badges.
let data = { profile: { name: '', headline: '' }, items: [] };

// What the search box and filters are currently set to.
const filters = { search: '', type: 'all', status: 'all', skill: '' };

let manageMode = false;   // true = you can add, edit and delete
let readOnly = false;     // true = the page was published, so visitors can't edit
let editingId = null;     // id of the item open in the editor (null = adding a new one)
let editorImage = '';     // the image chosen in the editor
let detailId = null;      // id of the item open in the detail view


/* ---------- 3. Small helpers ---------- */

// Shortcut for finding one element on the page, e.g. $('#grid').
function $(selector) {
  return document.querySelector(selector);
}

// Makes text safe to put inside HTML, so a title like "<b>" is shown as text
// instead of being treated as an HTML tag.
function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// Returns the link if it is a normal web address, otherwise an empty string.
function cleanLink(link) {
  link = String(link || '').trim();
  if (link.startsWith('http://') || link.startsWith('https://')) {
    return link;
  }
  return '';
}

// Images can be an uploaded image (starts with "data:image/") or a web address.
function cleanImage(image) {
  if (typeof image === 'string' && image.startsWith('data:image/')) {
    return image;
  }
  return cleanLink(image);
}

function newId() {
  return 'id-' + Date.now() + '-' + Math.floor(Math.random() * 1000000);
}

function findItem(id) {
  return data.items.find(item => item.id === id);
}

function plural(count, word) {
  return count + ' ' + word + (count === 1 ? '' : 's');
}


/* ---------- 4. Dates ---------- */

// Dates are stored as text like "2025-03-31".

function dateFromToday(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function daysUntil(dateText) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const date = new Date(dateText + 'T00:00:00');
  const oneDay = 24 * 60 * 60 * 1000;
  return Math.round((date - today) / oneDay);
}

function formatDate(dateText) {
  if (!dateText) return '';
  const date = new Date(dateText + 'T00:00:00');
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

// Works out if an item is valid, expiring soon, expired, or never expires.
function getStatus(item) {
  if (!item.expiryDate) {
    return { key: 'lifetime', label: 'No expiry' };
  }
  const days = daysUntil(item.expiryDate);
  if (days < 0) {
    return { key: 'expired', label: 'Expired' };
  }
  if (days <= EXPIRING_SOON_DAYS) {
    return { key: 'expiring', label: 'Expires in ' + days + ' days' };
  }
  return { key: 'valid', label: 'Valid' };
}


/* ---------- 5. Creating items ---------- */

// Takes any object (from the form, a saved file, etc.) and returns an item
// that always has the same fields. Missing fields get sensible defaults.
function makeItem(input) {
  let skills = input.skills || [];
  if (typeof skills === 'string') {
    skills = skills.split(',');          // "Python, Cloud" -> ["Python", " Cloud"]
  }
  skills = skills.map(skill => String(skill).trim()).filter(skill => skill !== '');

  return {
    id: input.id || newId(),
    type: input.type === 'badge' ? 'badge' : 'certificate',
    title: String(input.title || 'Untitled').trim(),
    issuer: String(input.issuer || '').trim(),
    issueDate: input.issueDate || '',
    expiryDate: input.expiryDate || '',
    credentialId: String(input.credentialId || '').trim(),
    url: cleanLink(input.url),
    image: cleanImage(input.image),
    skills: skills,
    description: String(input.description || '').trim(),
    featured: Boolean(input.featured),
    sample: Boolean(input.sample),
  };
}

// Same idea as makeItem, but for the whole data object.
function makeData(input) {
  const profile = (input && input.profile) || {};
  const items = (input && Array.isArray(input.items)) ? input.items : [];
  return {
    profile: {
      name: profile.name || 'Your Name',
      headline: profile.headline || '',
    },
    items: items.map(makeItem),
  };
}

function makeSampleItems() {
  const samples = [
    { type: 'certificate', title: 'Cloud Architecture Associate', issuer: 'Sample Cloud Academy', issueDate: dateFromToday(-400), expiryDate: dateFromToday(700), credentialId: 'SCA-2041-7781', skills: ['Cloud', 'Networking', 'Security'], description: 'Designing resilient, cost-efficient architectures on cloud infrastructure.', featured: true },
    { type: 'badge', title: 'Python Essentials', issuer: 'Open Code Guild', issueDate: dateFromToday(-300), skills: ['Python', 'Programming'], description: 'Core Python: data structures, functions, modules and testing.' },
    { type: 'certificate', title: 'Machine Learning Specialization', issuer: 'Data Science Institute', issueDate: dateFromToday(-200), skills: ['Machine Learning', 'Python'], description: 'Supervised and unsupervised learning, neural networks and model evaluation.' },
    { type: 'badge', title: 'Kubernetes Operator', issuer: 'Container Foundation', issueDate: dateFromToday(-700), expiryDate: dateFromToday(30), credentialId: 'KO-55-1902', skills: ['Kubernetes', 'DevOps'] },
    { type: 'certificate', title: 'Agile Practitioner', issuer: 'Project Leadership Council', issueDate: dateFromToday(-1200), expiryDate: dateFromToday(-20), skills: ['Agile', 'Scrum'] },
  ];
  return samples.map(sample => makeItem({ ...sample, sample: true }));
}


/* ---------- 6. Saving and loading ---------- */

// Saves `data` in the browser. Returns false if it didn't work.
function save() {
  if (readOnly) return true;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    // This usually means the browser's storage (about 5 MB) is full.
    showToast('Could not save: browser storage is full. Try smaller images or image links.');
    return false;
  }
}

function loadFromStorage() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return text ? makeData(JSON.parse(text)) : null;
  } catch (error) {
    return null;
  }
}

// When the site is hosted online, a "data.json" file next to index.html
// can provide the data (see "Export for publishing").
async function loadPublishedFile() {
  if (location.protocol === 'file:') return null;   // can't fetch files when opened by double-click
  try {
    const response = await fetch('data.json', { cache: 'no-store' });
    return response.ok ? await response.json() : null;
  } catch (error) {
    return null;
  }
}

async function loadData() {
  const published = await loadPublishedFile();
  const wantsToEdit = location.search.includes('edit');   // open index.html?edit to edit anyway

  if (published && published.published && !wantsToEdit) {
    readOnly = true;
    return makeData(published);
  }
  const saved = loadFromStorage();
  if (saved) return saved;
  if (published) return makeData(published);

  // First visit: show some examples.
  return makeData({
    profile: { name: 'Your Name', headline: 'Certifications, badges & continuous learning' },
    items: makeSampleItems(),
  });
}


/* ---------- 7. Search and filters ---------- */

// Returns only the items that match the search box and filters.
function getVisibleItems() {
  const search = filters.search.trim().toLowerCase();

  return data.items.filter(item => {
    const status = getStatus(item).key;

    if (filters.type !== 'all' && item.type !== filters.type) return false;
    if (filters.status === 'active' && status === 'expired') return false;
    if (filters.status === 'expiring' && status !== 'expiring') return false;
    if (filters.status === 'expired' && status !== 'expired') return false;
    if (filters.skill && !item.skills.includes(filters.skill)) return false;

    if (search) {
      const allText = [item.title, item.issuer, item.credentialId, item.description, ...item.skills]
        .join(' ')
        .toLowerCase();
      if (!allText.includes(search)) return false;
    }
    return true;
  });
}

function clearFilters() {
  filters.search = '';
  filters.type = 'all';
  filters.status = 'all';
  filters.skill = '';
  $('#search').value = '';
}


/* ---------- 8. Drawing the page ---------- */

// Redraws everything. Call this after any change.
function render() {
  renderControls();
  renderProfile();
  renderStats();
  renderSkills();
  renderGrid();
}

function renderControls() {
  document.body.classList.toggle('is-manage', manageMode);
  document.body.classList.toggle('is-readonly', readOnly);

  for (const button of document.querySelectorAll('#typeFilter button')) {
    button.classList.toggle('active', button.dataset.type === filters.type);
  }
  $('#statusFilter').value = filters.status;
  $('#modeBtn').textContent = manageMode ? '✓ Done' : '✎ Manage';

  const isDark = document.documentElement.dataset.theme === 'dark';
  $('#themeBtn').textContent = isDark ? '☀' : '☾';

  const hasSamples = data.items.some(item => item.sample);
  $('#sampleBanner').hidden = readOnly || !hasSamples;
}

function renderProfile() {
  const nameEl = $('#profileName');
  const headlineEl = $('#profileHeadline');

  // In manage mode you can click your name/headline and type to change them.
  const canEdit = manageMode && !readOnly;
  nameEl.contentEditable = canEdit ? 'plaintext-only' : 'false';
  headlineEl.contentEditable = canEdit ? 'plaintext-only' : 'false';

  // Don't overwrite the text while you're typing in it.
  if (document.activeElement !== nameEl) nameEl.textContent = data.profile.name;
  if (document.activeElement !== headlineEl) headlineEl.textContent = data.profile.headline;

  document.title = data.profile.name + ' – Certifications & Badges';
  $('#footText').textContent = data.profile.name + ' · ' + plural(data.items.length, 'credential');
}

function renderStats() {
  const items = data.items;
  const countStatus = key => items.filter(item => getStatus(item).key === key).length;
  const certificates = items.filter(item => item.type === 'certificate').length;

  // Each tile shows a number. Clicking it sets the filters to `type` and `status`.
  const tiles = [
    { label: 'Total',         value: items.length,               type: 'all',         status: 'all' },
    { label: 'Certificates',  value: certificates,               type: 'certificate', status: 'all' },
    { label: 'Badges',        value: items.length - certificates, type: 'badge',      status: 'all' },
    { label: 'Expiring soon', value: countStatus('expiring'),    type: 'all',         status: 'expiring', tone: 'warn' },
    { label: 'Expired',       value: countStatus('expired'),     type: 'all',         status: 'expired',  tone: 'bad' },
  ];

  $('#stats').innerHTML = tiles.map(tile => {
    const isActive = filters.type === tile.type && filters.status === tile.status && !filters.search && !filters.skill;
    return `
      <button type="button" class="stat ${tile.tone ? 'tone-' + tile.tone : ''} ${isActive ? 'active' : ''}"
              data-type="${tile.type}" data-status="${tile.status}">
        <span class="stat-value">${tile.value}</span>
        <span class="stat-label">${tile.label}</span>
      </button>`;
  }).join('');
}

function renderSkills() {
  // Count how many items have each skill, e.g. { Python: 2, Cloud: 1 }
  const counts = {};
  for (const item of data.items) {
    for (const skill of item.skills) {
      counts[skill] = (counts[skill] || 0) + 1;
    }
  }

  // Most common skills first, at most 18.
  const skills = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 18);

  const box = $('#skills');
  box.hidden = skills.length === 0;
  box.innerHTML = '<span class="skills-label">Skills</span>' + skills.map(skill => `
    <button type="button" class="chip ${filters.skill === skill ? 'active' : ''}" data-skill="${escapeHtml(skill)}">
      ${escapeHtml(skill)}<span>${counts[skill]}</span>
    </button>`).join('');
}

function renderGrid() {
  const items = getVisibleItems();
  let html = '';

  if (manageMode && !readOnly) {
    html += `
      <button type="button" class="add-tile" data-action="add">
        <span class="plus">+</span>
        <span>Add certificate or badge</span>
        <small>or press N</small>
      </button>`;
  }
  for (const item of items) {
    html += cardHtml(item);
  }
  $('#grid').innerHTML = html;

  renderEmptyMessage(items.length);
}

function renderEmptyMessage(visibleCount) {
  const box = $('#empty');

  if (visibleCount > 0 || manageMode) {
    box.hidden = true;
    return;
  }
  box.hidden = false;

  if (data.items.length > 0) {
    box.innerHTML = `
      <div class="big">🔍</div>
      <h3>Nothing matches these filters</h3>
      <button type="button" class="btn" data-action="clear-filters">Clear filters</button>`;
  } else if (readOnly) {
    box.innerHTML = '<div class="big">🏅</div><h3>Nothing here yet</h3>';
  } else {
    box.innerHTML = `
      <div class="big">🏅</div>
      <h3>No credentials yet</h3>
      <p>Add your first certificate or badge to start your collection.</p>
      <button type="button" class="btn btn-primary" data-action="add">+ Add your first</button>`;
  }
}

// The picture at the top of a card. If there is no image, we show the
// issuer's initials on a coloured background instead.
function imageHtml(item) {
  if (item.image) {
    return `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" loading="lazy">`;
  }
  const name = item.issuer || item.title;
  const initials = name.split(' ').filter(word => word).slice(0, 2).map(word => word[0]).join('').toUpperCase();

  // Pick a colour (0 to 359) from the name, so each issuer keeps the same colour.
  let hue = 0;
  for (const letter of name) {
    hue = (hue * 31 + letter.charCodeAt(0)) % 360;
  }
  return `<div class="ph ph-${item.type}" style="--h:${hue}"><span>${escapeHtml(initials)}</span></div>`;
}

// Builds the HTML for one card.
// The `data-action` attributes tell the click handler (section 9) what each button does.
function cardHtml(item) {
  const status = getStatus(item);
  const typeLabel = item.type === 'badge' ? 'Badge' : 'Certificate';

  let tags = item.skills.slice(0, 3).map(skill => `<span class="tag">${escapeHtml(skill)}</span>`).join('');
  if (item.skills.length > 3) {
    tags += `<span class="tag">+${item.skills.length - 3}</span>`;
  }

  return `
    <article class="card type-${item.type} ${item.featured ? 'featured' : ''} ${status.key === 'expired' ? 'is-expired' : ''}"
             data-id="${escapeHtml(item.id)}" tabindex="0">
      ${item.featured ? '<span class="featured-flag">★ Featured</span>' : ''}

      <div class="card-actions">
        <button type="button" class="icon-btn" data-action="move-left"  title="Move left">‹</button>
        <button type="button" class="icon-btn" data-action="move-right" title="Move right">›</button>
        <button type="button" class="icon-btn ${item.featured ? 'is-on' : ''}" data-action="feature" title="Feature">★</button>
        <button type="button" class="icon-btn" data-action="edit"   title="Edit">✎</button>
        <button type="button" class="icon-btn" data-action="delete" title="Delete">🗑</button>
      </div>

      <div class="card-media">${imageHtml(item)}</div>

      <div class="card-body">
        <div class="card-meta">
          <span class="pill">${typeLabel}</span>
          <span class="pill status-${status.key}">${status.label}</span>
        </div>
        <h3>${escapeHtml(item.title)}</h3>
        ${item.issuer ? `<p class="issuer">${escapeHtml(item.issuer)}</p>` : ''}
        ${tags ? `<div class="tags">${tags}</div>` : ''}
        <div class="card-foot">
          <span>${item.issueDate ? 'Issued ' + formatDate(item.issueDate) : ''}</span>
          ${item.url ? `<a class="verify-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener">Verify ↗</a>` : ''}
        </div>
      </div>
    </article>`;
}


/* ---------- 9. Clicking on cards ---------- */

$('#grid').addEventListener('click', event => {
  if (event.target.closest('a')) return;   // let "Verify" links open normally

  const button = event.target.closest('[data-action]');
  const card = event.target.closest('.card');
  const action = button ? button.dataset.action : null;
  const id = card ? card.dataset.id : null;

  if (action === 'add') openEditor(null);
  else if (action === 'edit') openEditor(id);
  else if (action === 'delete') deleteItem(id);
  else if (action === 'feature') toggleFeatured(id);
  else if (action === 'move-left') moveItem(id, -1);
  else if (action === 'move-right') moveItem(id, +1);
  else if (card) openDetail(id);
});

// Pressing Enter on a focused card opens it.
$('#grid').addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.classList.contains('card')) {
    openDetail(event.target.dataset.id);
  }
});

function deleteItem(id) {
  const index = data.items.findIndex(item => item.id === id);
  if (index === -1) return;

  const removed = data.items[index];
  data.items.splice(index, 1);
  save();
  render();

  showToast('Deleted "' + removed.title + '"', () => {
    data.items.splice(index, 0, removed);   // put it back where it was
    save();
    render();
  });
}

function toggleFeatured(id) {
  const item = findItem(id);
  item.featured = !item.featured;
  save();
  render();
}

// Swaps an item with its neighbour on screen. direction is -1 (left) or +1 (right).
function moveItem(id, direction) {
  const visible = getVisibleItems();
  const position = visible.findIndex(item => item.id === id);
  const neighbour = visible[position + direction];
  if (!neighbour) return;   // already at the start or end

  const a = data.items.findIndex(item => item.id === id);
  const b = data.items.findIndex(item => item.id === neighbour.id);
  [data.items[a], data.items[b]] = [data.items[b], data.items[a]];
  save();
  render();
}


/* ---------- 10. Detail view (the popup when you click a card) ---------- */

function openDetail(id) {
  detailId = id;
  renderDetail();
  if (!$('#detail').open) $('#detail').showModal();
}

function renderDetail() {
  const item = findItem(detailId);
  const status = getStatus(item);
  const list = getVisibleItems();
  const position = list.findIndex(other => other.id === item.id);

  let expires = 'Never';
  if (item.expiryDate) {
    expires = formatDate(item.expiryDate);
  }

  $('#detail').innerHTML = `
    <div class="detail ${item.type}">
      <div class="detail-media">${imageHtml(item)}</div>
      <div class="detail-body">
        <div class="detail-top">
          <div class="detail-nav">
            ${list.length > 1 ? `
              <button type="button" class="icon-btn" data-action="previous" title="Previous">‹</button>
              <span>${position + 1} / ${list.length}</span>
              <button type="button" class="icon-btn" data-action="next" title="Next">›</button>` : ''}
          </div>
          <button type="button" class="icon-btn" data-action="close" title="Close">✕</button>
        </div>

        <div class="card-meta">
          <span class="pill">${item.type === 'badge' ? 'Badge' : 'Certificate'}</span>
          <span class="pill status-${status.key}">${status.label}</span>
        </div>
        <h2>${escapeHtml(item.title)}</h2>
        ${item.issuer ? `<p class="issuer">Issued by ${escapeHtml(item.issuer)}</p>` : ''}

        <dl class="facts">
          ${item.issueDate ? `<dt>Issued</dt><dd>${formatDate(item.issueDate)}</dd>` : ''}
          <dt>Expires</dt><dd>${expires}</dd>
          ${item.credentialId ? `
            <dt>Credential ID</dt>
            <dd class="cred-id">
              <code>${escapeHtml(item.credentialId)}</code>
              <button type="button" class="btn btn-sm" data-action="copy">Copy</button>
            </dd>` : ''}
        </dl>

        ${item.description ? `<p class="desc">${escapeHtml(item.description)}</p>` : ''}
        ${item.skills.length ? `<div class="tags">${item.skills.map(skill => `<span class="tag">${escapeHtml(skill)}</span>`).join('')}</div>` : ''}

        <div class="detail-actions">
          ${item.url ? `<a class="btn btn-primary" href="${escapeHtml(item.url)}" target="_blank" rel="noopener">Verify credential ↗</a>` : ''}
          ${readOnly ? '' : `
            <button type="button" class="btn" data-action="edit">✎ Edit</button>
            <button type="button" class="btn btn-danger" data-action="delete">🗑 Delete</button>`}
        </div>
      </div>
    </div>`;
}

// Shows the previous (-1) or next (+1) item, wrapping around at the ends.
function showNeighbour(direction) {
  const list = getVisibleItems();
  const position = list.findIndex(item => item.id === detailId);
  const next = (position + direction + list.length) % list.length;
  detailId = list[next].id;
  renderDetail();
}

$('#detail').addEventListener('click', event => {
  const dialog = $('#detail');

  // Clicking the dark area around the popup closes it.
  if (event.target === dialog) {
    dialog.close();
    return;
  }

  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;

  if (action === 'close') dialog.close();
  if (action === 'previous') showNeighbour(-1);
  if (action === 'next') showNeighbour(+1);
  if (action === 'copy') {
    navigator.clipboard.writeText(findItem(detailId).credentialId);
    button.textContent = 'Copied!';
  }
  if (action === 'edit') {
    dialog.close();
    openEditor(detailId);
  }
  if (action === 'delete') {
    dialog.close();
    deleteItem(detailId);
  }
});

$('#detail').addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') showNeighbour(-1);
  if (event.key === 'ArrowRight') showNeighbour(+1);
});


/* ---------- 11. Editor (the add / edit form) ---------- */

const form = $('#editorForm');

// Shortcut for a form field by its name, e.g. field('title').
function field(name) {
  return form.elements[name];
}

// Opens the form. Pass an id to edit that item, or null to add a new one.
function openEditor(id) {
  if (readOnly) return;
  editingId = id;
  const item = id ? findItem(id) : makeItem({});

  $('#editorTitle').textContent = id ? 'Edit credential' : 'Add credential';
  field('type').value = item.type;
  field('title').value = id ? item.title : '';
  field('issuer').value = item.issuer;
  field('credentialId').value = item.credentialId;
  field('issueDate').value = item.issueDate;
  field('expiryDate').value = item.expiryDate;
  field('url').value = item.url;
  field('skills').value = item.skills.join(', ');
  field('description').value = item.description;
  field('featured').checked = item.featured;

  editorImage = item.image;
  field('imageUrl').value = item.image.startsWith('data:') ? '' : item.image;

  // Suggest issuers you've used before.
  const issuers = [...new Set(data.items.map(other => other.issuer).filter(issuer => issuer))];
  $('#issuerList').innerHTML = issuers.map(issuer => `<option value="${escapeHtml(issuer)}">`).join('');

  hideFormError();
  showImagePreview();
  $('#editor').showModal();
  field('title').focus();
}

function showFormError(message) {
  $('#formError').textContent = message;
  $('#formError').hidden = false;
}

function hideFormError() {
  $('#formError').hidden = true;
}

function showImagePreview() {
  if (editorImage) {
    $('#dzPreview').innerHTML = `
      <img src="${escapeHtml(editorImage)}" alt="Preview">
      <button type="button" class="dz-remove" data-action="remove-image" title="Remove image">✕</button>`;
  } else {
    $('#dzPreview').textContent = '🖼';
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();   // stop the browser from reloading the page

  const title = field('title').value.trim();
  const issueDate = field('issueDate').value;
  const expiryDate = field('expiryDate').value;
  const url = field('url').value.trim();
  const imageUrl = field('imageUrl').value.trim();

  // Check the form before saving.
  if (!title) {
    showFormError('Please enter a title.');
    return;
  }
  if (issueDate && expiryDate && expiryDate < issueDate) {
    showFormError('The expiry date is before the issue date.');
    return;
  }
  if (url && !cleanLink(url)) {
    showFormError('The verification URL must start with http:// or https://');
    return;
  }
  if (imageUrl && !cleanLink(imageUrl)) {
    showFormError('The image URL must start with http:// or https://');
    return;
  }

  const newItem = makeItem({
    id: editingId,
    type: field('type').value,
    title: title,
    issuer: field('issuer').value,
    issueDate: issueDate,
    expiryDate: expiryDate,
    credentialId: field('credentialId').value,
    url: url,
    image: editorImage,
    skills: field('skills').value,
    description: field('description').value,
    featured: field('featured').checked,
  });

  const oldItems = data.items.slice();   // a copy, in case saving fails
  if (editingId) {
    const index = data.items.findIndex(item => item.id === editingId);
    data.items[index] = newItem;
  } else {
    data.items.unshift(newItem);          // new items go first
  }

  if (!save()) {
    data.items = oldItems;
    showFormError('Could not save: browser storage is full. Try a smaller image or an image URL.');
    return;
  }

  $('#editor').close();
  clearFilters();   // so you can see the item you just saved
  render();
  showToast(editingId ? 'Changes saved' : 'Added "' + newItem.title + '"');
});

// The Cancel and ✕ buttons.
$('#editor').addEventListener('click', event => {
  if (event.target.closest('[data-close]')) {
    $('#editor').close();
  }
});


/* ---------- 12. Uploading an image or PDF ---------- */

function isPdf(file) {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

function isImageOrPdf(file) {
  return file.type.startsWith('image/') || isPdf(file);
}

// Called when you pick, drop or paste a file in the editor.
async function useFile(file) {
  if (!file) return;
  if (!isImageOrPdf(file)) {
    showFormError('Please choose an image or PDF file.');
    return;
  }

  $('#dzPreview').textContent = 'Loading…';
  try {
    let canvas;
    if (isPdf(file)) {
      canvas = await pdfToCanvas(file);
    } else {
      canvas = await imageToCanvas(file);
    }
    // Turn the picture into text we can save. WEBP keeps it small.
    editorImage = canvas.toDataURL('image/webp', 0.85);
    field('imageUrl').value = '';
    hideFormError();
  } catch (error) {
    console.error(error);
    if (isPdf(file)) {
      showFormError('Could not read that PDF. (You need an internet connection the first time.)');
    } else {
      showFormError('Could not read that image.');
    }
  }
  showImagePreview();
}

// Draws an image file onto a canvas, shrinking it if it's bigger than MAX_IMAGE_SIZE.
async function imageToCanvas(file) {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  await image.decode();   // wait until the image has loaded

  const scale = Math.min(1, MAX_IMAGE_SIZE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);

  URL.revokeObjectURL(image.src);
  return canvas;
}

// Draws the first page of a PDF onto a canvas.
async function pdfToCanvas(file) {
  const pdfjs = await import(PDFJS_URL);
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data: bytes }).promise;
  const page = await pdf.getPage(1);

  // Work out how much to scale the page so it fits in MAX_IMAGE_SIZE.
  const normalSize = page.getViewport({ scale: 1 });
  const scale = MAX_IMAGE_SIZE / Math.max(normalSize.width, normalSize.height);
  const viewport = page.getViewport({ scale: scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const context = canvas.getContext('2d');
  context.fillStyle = 'white';                       // PDFs have a white page
  context.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: context, viewport: viewport }).promise;
  pdf.destroy();
  return canvas;
}

const dropzone = $('#dropzone');

// Click the box to choose a file (or click ✕ to remove the image).
dropzone.addEventListener('click', event => {
  if (event.target.closest('[data-action="remove-image"]')) {
    editorImage = '';
    showImagePreview();
    return;
  }
  $('#imageInput').click();
});

// After choosing a file in the file picker.
$('#imageInput').addEventListener('change', event => {
  useFile(event.target.files[0]);
  event.target.value = '';   // lets you pick the same file again later
});

// Dragging a file onto the box.
dropzone.addEventListener('dragover', event => {
  event.preventDefault();   // needed so the browser allows dropping here
  dropzone.classList.add('over');
});
dropzone.addEventListener('dragleave', () => {
  dropzone.classList.remove('over');
});
dropzone.addEventListener('drop', event => {
  event.preventDefault();   // stop the browser from opening the file
  dropzone.classList.remove('over');
  useFile(event.dataTransfer.files[0]);
});

// Pasting an image (Ctrl+V) while the editor is open.
$('#editor').addEventListener('paste', event => {
  const file = event.clipboardData.files[0];
  if (file) {
    event.preventDefault();
    useFile(file);
  }
});

// Typing an image web address instead of uploading.
field('imageUrl').addEventListener('input', event => {
  editorImage = cleanLink(event.target.value);
  showImagePreview();
});


/* ---------- 13. Little pop-up messages ("toasts") ---------- */

// Shows a message at the bottom of the screen for 5 seconds.
// If you pass an `undo` function, an "Undo" button is shown too.
function showToast(message, undo) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;

  if (undo) {
    const button = document.createElement('button');
    button.textContent = 'Undo';
    button.addEventListener('click', () => {
      undo();
      toast.remove();
    });
    toast.append(button);
  }

  $('#toasts').append(toast);
  setTimeout(() => toast.remove(), 5000);
}


/* ---------- 14. The ⋯ menu: backup, import, publish ---------- */

// Downloads `content` as a JSON file.
function downloadJson(fileName, content) {
  const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
}

$('#moreMenu').addEventListener('click', event => {
  const button = event.target.closest('[data-menu]');
  if (!button) return;
  $('#moreMenu').open = false;   // close the menu
  const choice = button.dataset.menu;

  if (choice === 'export') {
    const today = new Date().toISOString().slice(0, 10);
    downloadJson('certfolio-backup-' + today + '.json', data);
    showToast('Backup downloaded');
  }

  if (choice === 'publish') {
    downloadJson('data.json', { ...data, published: true });
    showToast('data.json downloaded. Put it next to index.html on your web host.');
  }

  if (choice === 'import') {
    $('#importInput').click();   // the rest happens in the 'change' handler below
  }

  if (choice === 'samples') {
    data.items.push(...makeSampleItems());
    save();
    render();
    showToast('Sample entries added');
  }

  if (choice === 'clear') {
    if (!confirm('Delete all ' + data.items.length + ' credentials?')) return;
    const backup = data.items;
    data.items = [];
    save();
    render();
    showToast('Everything deleted', () => {
      data.items = backup;
      save();
      render();
    });
  }
});

// Close the menu when clicking anywhere else.
document.addEventListener('click', event => {
  if (!$('#moreMenu').contains(event.target)) {
    $('#moreMenu').open = false;
  }
});

$('#importInput').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;

  try {
    const imported = JSON.parse(await file.text());
    if (!Array.isArray(imported.items)) throw new Error('No items in file');

    const message = 'Replace your ' + data.items.length + ' entries with ' + imported.items.length + ' from "' + file.name + '"?';
    if (data.items.length > 0 && !confirm(message)) return;

    data = makeData(imported);
    save();
    clearFilters();
    render();
    showToast('Imported ' + plural(data.items.length, 'credential'));
  } catch (error) {
    showToast('That file is not a valid CertFolio backup.');
  }
});


/* ---------- 15. Toolbar, filters and other buttons ---------- */

$('#search').addEventListener('input', event => {
  filters.search = event.target.value;
  render();
});

$('#typeFilter').addEventListener('click', event => {
  const button = event.target.closest('[data-type]');
  if (!button) return;
  filters.type = button.dataset.type;
  render();
});

$('#statusFilter').addEventListener('change', event => {
  filters.status = event.target.value;
  render();
});

// Clicking a stat tile, e.g. "Badges", shows only those.
$('#stats').addEventListener('click', event => {
  const tile = event.target.closest('.stat');
  if (!tile) return;
  clearFilters();
  filters.type = tile.dataset.type;
  filters.status = tile.dataset.status;
  render();
});

// Clicking a skill shows only items with that skill. Click again to undo.
$('#skills').addEventListener('click', event => {
  const chip = event.target.closest('[data-skill]');
  if (!chip) return;
  filters.skill = (filters.skill === chip.dataset.skill) ? '' : chip.dataset.skill;
  render();
});

// Buttons inside the "nothing here" message.
$('#empty').addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'clear-filters') {
    clearFilters();
    render();
  }
  if (button.dataset.action === 'add') {
    manageMode = true;
    render();
    openEditor(null);
  }
});

$('#modeBtn').addEventListener('click', () => {
  manageMode = !manageMode;
  render();
});

$('#themeBtn').addEventListener('click', () => {
  const isDark = document.documentElement.dataset.theme === 'dark';
  const newTheme = isDark ? 'light' : 'dark';
  document.documentElement.dataset.theme = newTheme;
  localStorage.setItem(THEME_KEY, newTheme);
  renderControls();
});

$('#removeSamples').addEventListener('click', () => {
  data.items = data.items.filter(item => !item.sample);
  save();
  render();
});

// Saving your name and headline after you edit them on the page.
function saveProfileText(element, key) {
  element.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      element.blur();   // pressing Enter finishes editing
    }
  });
  element.addEventListener('blur', () => {
    if (!manageMode) return;
    data.profile[key] = element.textContent.trim();
    if (key === 'name' && !data.profile.name) data.profile.name = 'Your Name';
    save();
    renderProfile();
  });
}
saveProfileText($('#profileName'), 'name');
saveProfileText($('#profileHeadline'), 'headline');

// Keyboard shortcuts: "/" jumps to search, "N" adds a new item.
document.addEventListener('keydown', event => {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName) || event.target.isContentEditable;
  const popupOpen = $('#editor').open || $('#detail').open;
  if (typing || popupOpen || event.ctrlKey || event.metaKey) return;

  if (event.key === '/') {
    event.preventDefault();
    $('#search').focus();
  }
  if ((event.key === 'n' || event.key === 'N') && !readOnly) {
    event.preventDefault();
    manageMode = true;
    render();
    openEditor(null);
  }
});


/* ---------- 16. Start the app ---------- */

async function start() {
  data = await loadData();
  render();

  // Warn about anything expiring soon.
  const expiring = data.items.filter(item => getStatus(item).key === 'expiring').length;
  if (expiring > 0 && !readOnly) {
    showToast(plural(expiring, 'credential') + ' will expire within ' + EXPIRING_SOON_DAYS + ' days');
  }
}

start();
