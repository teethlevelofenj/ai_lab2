// script.js — оновлено для лабораторної 2 (еталони + евклідова норма)
const fileInput = document.getElementById('fileInput');
const processBtn = document.getElementById('processBtn');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const originalImg = document.getElementById('original');
const featuresPre = document.getElementById('features');
const normPre = document.getElementById('normVector');
const templatesListDiv = document.getElementById('templatesList');
const templatesInputsDiv = document.getElementById('templatesInputs');
const distancesDiv = document.getElementById('distances');
const classificationDiv = document.getElementById('classification');
let chart = null;

const STANDARD_W = 200, STANDARD_H = 200;
const ROWS = 5, COLS = 5;
const THRESHOLD = 128;

const templates = []; // збережені еталони {name, features, norm, imgSrc}

initTemplateInputs();

processBtn.addEventListener('click', () => {
  const file = fileInput.files[0];
  if (!file) return alert('Оберіть зображення невідомого образу!');
  const img = new Image();
  img.onload = () => {
    originalImg.src = img.src;
    processImageToCanvas(img, STANDARD_W, STANDARD_H, () => {
      const imageData = ctx.getImageData(0, 0, STANDARD_W, STANDARD_H);
      const binary = binarizeToBinaryArray(imageData, THRESHOLD);
      const features = buildFeatures(binary, STANDARD_W, STANDARD_H, ROWS, COLS);
      const norm = normalizeVector(features);

      featuresPre.textContent = JSON.stringify(features, null, 2);
      normPre.textContent = JSON.stringify(norm, null, 2);

      drawChart(features);
      drawGrid(ROWS, COLS);

      // відстані до кожного еталону
      if (templates.length === 0) {
        distancesDiv.textContent = 'Еталони відсутні. Додайте хоча б один еталон.';
        classificationDiv.textContent = '';
      } else {
        const results = [];
        for (const t of templates) {
          const dNorm = euclideanDistance(norm, t.norm);
          const dAbs = euclideanDistance(features, t.features);
          results.push({ name: t.name, dNorm, dAbs });
        }
     
        distancesDiv.innerHTML = results.map(r => 
          `<div>${escapeHtml(r.name)} — по нормованому: ${r.dNorm.toFixed(4)}, по абсолютному: ${r.dAbs.toFixed(2)}</div>`
        ).join('');
    
        const best = results.reduce((a,b) => a.dNorm < b.dNorm ? a : b);
        classificationDiv.textContent = `Класифікація: ${best.name} (відстань по нормованому = ${best.dNorm.toFixed(4)})`;
      }
    });
  };
  img.src = URL.createObjectURL(file);
});

// ------------- Ініціалізація полів для 4 еталонів --------------
function initTemplateInputs() {
  for (let i = 1; i <= 4; i++) {
    const wrapper = document.createElement('div');
    wrapper.style.marginBottom = '8px';
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.id = `templateFile${i}`;
    const btn = document.createElement('button');
    btn.textContent = `Зберегти еталон ${i}`;
    btn.style.marginLeft = '6px';
    btn.addEventListener('click', () => handleSaveTemplate(input.files[0], `Еталон ${i}`));
    wrapper.appendChild(input);
    wrapper.appendChild(btn);
    templatesInputsDiv.appendChild(wrapper);
  }
}

function handleSaveTemplate(file, name) {
  if (!file) return alert('Оберіть файл для еталону!');
  const img = new Image();
  img.onload = () => {
    // використаємо тимчасовий canvas (той самий) щоб обчислити вектори
    processImageToCanvas(img, STANDARD_W, STANDARD_H, () => {
      const imageData = ctx.getImageData(0, 0, STANDARD_W, STANDARD_H);
      const binary = binarizeToBinaryArray(imageData, THRESHOLD);
      const features = buildFeatures(binary, STANDARD_W, STANDARD_H, ROWS, COLS);
      const norm = normalizeVector(features);
      const reader = new FileReader();
      reader.onload = () => {
        const imgSrc = reader.result;
        // зберегти еталон
        templates.push({ name, features, norm, imgSrc });
        renderTemplatesList();
        alert(`Збережено еталон "${name}".`);
      };
      reader.readAsDataURL(file);
    });
  };
  img.src = URL.createObjectURL(file);
}

function renderTemplatesList() {
  templatesListDiv.innerHTML = '';
  for (const t of templates) {
    const card = document.createElement('div');
    card.className = 'template-card';
    card.innerHTML = `
      <div><strong>${escapeHtml(t.name)}</strong></div>
      <img src="${t.imgSrc}" class="small-img" alt="${escapeHtml(t.name)}">
      <div><em>Абсолютний:</em><pre>${JSON.stringify(t.features, null, 2)}</pre></div>
      <div><em>Нормований:</em><pre>${JSON.stringify(t.norm, null, 2)}</pre></div>
    `;
    templatesListDiv.appendChild(card);
  }
}

// ------------- Обробка зображення, бінаризація, побудова векторів ---------------
function processImageToCanvas(img, w, h, callback) {
  canvas.width = w;
  canvas.height = h;
  ctx.clearRect(0,0,w,h);
  ctx.drawImage(img, 0, 0, w, h);
  // бінаризація робиться в іншій функції (щоб зберегти оригінал на canvas для показу)
  callback();
}

function binarizeToBinaryArray(imageData, threshold) {
  const data = imageData.data;
  const binary = new Uint8Array(imageData.width * imageData.height);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    const gray = 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
    const value = gray < threshold ? 0 : 255;
    data[i] = data[i+1] = data[i+2] = value;
    binary[j] = value === 0 ? 1 : 0; // чорне = 1
  }
  // помістити оновлені значення назад в canvas для візуалізації
  ctx.putImageData(imageData, 0, 0);
  return binary;
}

function buildFeatures(binary, w, h, rows, cols) {
  const features = [];
  const cellH = Math.floor(h / rows);
  const cellW = Math.floor(w / cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let count = 0;
      const y0 = r * cellH, y1 = (r === rows-1) ? h : (r+1)*cellH;
      const x0 = c * cellW, x1 = (c === cols-1) ? w : (c+1)*cellW;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          count += binary[y * w + x];
        }
      }
      features.push(count);
    }
  }
  return features;
}

function normalizeVector(vec) {
  const maxVal = Math.max(...vec);
  if (maxVal === 0) return vec.map(v => 0);
  return vec.map(v => v / maxVal);
}

// ------------- Евклідова відстань та класифікація ---------------
function euclideanDistance(v1, v2) {
  let sum = 0;
  for (let i = 0; i < v1.length; i++) {
    const d = v1[i] - v2[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

// ------------- Візуалізація (графік та сітка) ---------------
function drawChart(values) {
  const labels = values.map((_, i) => i + 1);
  const ctxChart = document.getElementById('chart').getContext('2d');
  if (chart) chart.destroy();
  chart = new Chart(ctxChart, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Absolute feature values',
        data: values,
        backgroundColor: 'rgba(0, 123, 255, 0.6)'
      }]
    },
    options: { responsive: true, scales: { y: { beginAtZero: true } } }
  });
}

function drawGrid(rows, cols) {
  const w = canvas.width, h = canvas.height;
  ctx.strokeStyle = 'red';
  ctx.lineWidth = 1;
  const cellW = w / cols, cellH = h / rows;
  for (let i = 1; i < rows; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * cellH);
    ctx.lineTo(w, i * cellH);
    ctx.stroke();
  }
  for (let j = 1; j < cols; j++) {
    ctx.beginPath();
    ctx.moveTo(j * cellW, 0);
    ctx.lineTo(j * cellW, h);
    ctx.stroke();
  }
}

// ------------- Утиліти ---------------
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, function(m){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]; });
}
