import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";

const firebaseConfig = {
  apiKey: "AIzaSyDA7kg0LKVQ5cKc1va2tQnAWC3fPrniBdk",
  authDomain: "atenea-veco-001.firebaseapp.com",
  projectId: "atenea-veco-001",
  storageBucket: "atenea-veco-001.firebasestorage.app",
  messagingSenderId: "283167148547",
  appId: "1:283167148547:web:e3171e67cd1d809b959c36"
};

const app = initializeApp(firebaseConfig);
const API_URL = '/api/interpret';

// DOM Elements
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const cameraInput = document.getElementById('camera-input');
const filePreview = document.getElementById('file-preview');
const fileNameDisplay = document.getElementById('file-name-display');
const analyzeBtn = document.getElementById('analyze-btn');
const loadingOverlay = document.getElementById('loading');
const uploadArea = document.getElementById('upload-area');
const resultsArea = document.getElementById('results-area');

let currentFiles = [];

function showLoading(show) {
    if (show) {
        loadingOverlay.classList.remove('hidden');
        loadingOverlay.style.display = 'flex';
    } else {
        loadingOverlay.classList.add('hidden');
        loadingOverlay.style.display = 'none';
    }
}

function handleFilesAdded(files) {
    if (!files || files.length === 0) return;
    
    for (const file of files) {
        currentFiles.push(file);
    }
    
    updateGallery();
}

function updateGallery() {
    if (currentFiles.length === 0) return;
    
    fileNameDisplay.innerHTML = `<div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(80px, 1fr)); gap: 10px;">
        ${currentFiles.map((f, i) => `
            <div style="position:relative; background:rgba(255,255,255,0.1); border-radius:8px; padding:5px; font-size:10px;">
                📸 Part ${i+1}<br>
                <span style="font-size:8px; opacity:0.7;">${f.name.substring(0,10)}...</span>
                <button onclick="event.stopPropagation(); removeFile(${i})" style="position:absolute; top:-5px; right:-5px; background:red; color:white; border:none; border-radius:50%; width:16px; height:16px; cursor:pointer; font-size:10px;">×</button>
            </div>
        `).join('')}
    </div>`;
    
    filePreview.style.display = 'block';
    filePreview.classList.remove('hidden');
    
    // Update button text to reflect count
    analyzeBtn.innerText = currentFiles.length > 1 ? `Analitzar ${currentFiles.length} captures` : "Analitzar";
    
    // Hide large icons but KEEP buttons visible for adding more
    document.querySelector('.upload-card h3').style.display = 'none';
    document.querySelector('.upload-card p').style.display = 'none';
    document.querySelector('.upload-card .icon').style.display = 'none';
    document.querySelector('.upload-card .hint').style.display = 'none';
}

window.removeFile = function(index) {
    currentFiles.splice(index, 1);
    if (currentFiles.length === 0) {
        resetApp();
    } else {
        updateGallery();
    }
};

// Listeners
fileInput.addEventListener('change', (e) => handleFilesAdded(e.target.files));
cameraInput.addEventListener('change', (e) => handleFilesAdded(e.target.files));

// Paste Support
window.addEventListener('paste', e => {
    const items = (e.clipboardData || e.originalEvent.clipboardData).items;
    for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
            const file = items[i].getAsFile();
            const now = new Date();
            const fileName = `Paste_${now.getHours()}${now.getMinutes()}.png`;
            handleFilesAdded([new File([file], fileName, { type: file.type })]);
            break;
        }
    }
});

async function pasteFromClipboard() {
    try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
            for (const type of item.types) {
                if (type.startsWith('image/')) {
                    const blob = await item.getType(type);
                    const now = new Date();
                    handleFilesAdded([new File([blob], `Clipboard_${now.getHours()}${now.getMinutes()}.png`, { type: type })]);
                    return;
                }
            }
        }
        alert("Clipboard empty or no image.");
    } catch (err) {
        alert("Utilitza Ctrl+V al teclat.");
    }
}

document.getElementById('paste-manual-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    pasteFromClipboard();
});

analyzeBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (currentFiles.length === 0) return;

    analyzeBtn.disabled = true;
    analyzeBtn.innerText = "Processant...";
    
    const formData = new FormData();
    
    // Resize images before sending
    const resizedFiles = [];
    console.log("Starting image resizing for", currentFiles.length, "files");
    
    for (const file of currentFiles) {
        if (!file.type.startsWith('image/')) {
            resizedFiles.push(file);
            continue;
        }
        
        const resized = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                const MAX_SIZE = 1920; 
                
                if (width > height) {
                    if (width > MAX_SIZE) { height *= MAX_SIZE / width; width = MAX_SIZE; }
                } else {
                    if (height > MAX_SIZE) { width *= MAX_SIZE / height; height = MAX_SIZE; }
                }
                
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                canvas.toBlob(blob => {
                    URL.revokeObjectURL(img.src);
                    resolve(new File([blob], file.name, { type: 'image/jpeg' }));
                }, 'image/jpeg', 0.85);
            };
            img.onerror = () => reject(new Error("Error carregant la imatge per redimensionar"));
            img.src = URL.createObjectURL(file);
        });
        resizedFiles.push(resized);
    }

    resizedFiles.forEach(file => {
        formData.append('file', file);
    });

    showLoading(true);
    
    // Simulate progression of steps for visual feedback
    const steps = document.querySelectorAll('.loading-steps p');
    let currentStep = 0;
    const stepInterval = setInterval(() => {
        steps.forEach(s => s.style.color = '#94a3b8');
        steps[currentStep].style.color = '#22c55e';
        currentStep = (currentStep + 1) % steps.length;
    }, 2000);

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: formData
        });
        
        const contentType = response.headers.get("content-type");
        if (!response.ok) {
            let errorMsg = 'Server error';
            try {
                if (contentType && contentType.includes("application/json")) {
                    const errData = await response.json();
                    errorMsg = errData.error || errorMsg;
                } else {
                    const text = await response.text();
                    console.error("Non-JSON Error Response:", text);
                    errorMsg = `Status ${response.status}: Rebut HTML/Text en lloc de JSON. Possible error de configuració de Firebase.`;
                }
            } catch (e) {
                errorMsg = `Error processant resposta: ${response.status}`;
            }
            throw new Error(errorMsg);
        }
        
        if (contentType && contentType.includes("application/json")) {
            const result = await response.json();
            displayResults(result);
        } else {
            const text = await response.text();
            console.error("Unexpected response format:", text);
            throw new Error("La resposta del servidor no és JSON vàlid. Contacta amb l'administrador.");
        }
    } catch (error) {
        console.error("Analysis error:", error);
        alert('❌ Error: ' + error.message);
    } finally {
        clearInterval(stepInterval);
        showLoading(false);
        analyzeBtn.disabled = false;
        analyzeBtn.innerText = currentFiles.length > 1 ? `Analitzar ${currentFiles.length} captures` : "Analitzar";
    }
});

function displayResults(data) {
    uploadArea.classList.add('hidden');
    resultsArea.classList.remove('hidden');

    document.getElementById('casuistica-badge').innerText = data.casuistica;
    
    // Set Calificacion Badge
    const qBadge = document.getElementById('calificacion-badge');
    const calif = data.calificacion;
    qBadge.innerText = calif;
    
    if (calif === 'ACTUACIÓ PENAL') {
        qBadge.style.background = '#ef4444'; qBadge.style.color = 'white';
    } else if (calif === 'ACTUACIÓ ADMINISTRATIVA') {
        qBadge.style.background = '#facc15'; qBadge.style.color = 'black';
    } else {
        qBadge.style.background = '#22c55e'; qBadge.style.color = 'white';
    }
    
    document.getElementById('razonamiento').innerText = data.razonamiento_juridico;

    const fundList = document.getElementById('fundament-list');
    fundList.innerHTML = '';
    (data.fundamento_legal || []).forEach(item => {
        const li = document.createElement('li'); li.innerText = item;
        fundList.appendChild(li);
    });

    const stepsList = document.getElementById('steps-list');
    stepsList.innerHTML = '';
    (data.pasos_actuacion || []).forEach(step => {
        const li = document.createElement('li'); li.innerText = step;
        stepsList.appendChild(li);
    });

    document.getElementById('observaciones').innerText = data.observaciones_boletin;
    
    const histEl = document.getElementById('historial-text');
    histEl.innerText = data.historial_permiso || "No s'han detectat antecedents rellevants.";
}

window.resetApp = function() {
    uploadArea.classList.remove('hidden');
    resultsArea.classList.add('hidden');
    fileInput.value = '';
    cameraInput.value = '';
    currentFiles = [];
    filePreview.style.display = 'none';
    
    document.querySelector('.upload-card h3').style.display = 'block';
    document.querySelector('.upload-card p').style.display = 'block';
    document.querySelector('.upload-card .icon').style.display = 'block';
    document.querySelector('.upload-card .button-group').style.display = 'flex';
    document.querySelector('.upload-card .hint').style.display = 'block';
};

window.copyText = function(id) {
    const text = document.getElementById(id).innerText;
    navigator.clipboard.writeText(text).then(() => alert('Copiat!'));
};

// Login
const PASS = "2012";
const loginBtn = document.getElementById('login-btn');
const passInput = document.getElementById('password-input');
const loginScreen = document.getElementById('login-screen');
const mainApp = document.getElementById('main-app');

if (loginBtn) {
    loginBtn.addEventListener('click', () => {
        if (passInput.value === PASS) {
            loginScreen.classList.add('hidden');
            mainApp.classList.remove('hidden');
            sessionStorage.setItem('auth', 'true');
        } else {
            document.getElementById('login-error').classList.remove('hidden');
            passInput.value = '';
        }
    });
    passInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') loginBtn.click(); });
}

// Removed auto-login to allow F5 to return to initial screen
/*
if (sessionStorage.getItem('auth') === 'true') {
    if (loginScreen) loginScreen.classList.add('hidden');
    if (mainApp) mainApp.classList.remove('hidden');
}
*/
