# 🛡️ Atenea VECO

**Intel·ligència Visual Forense per a la Unitat de Trànsit - Mossos d'Esquadra**

Aquest projecte utilitza IA d'última generació (Gemini 1.5 Flash) per a interpretar pantalles de la DGT (VECO) amb total seguretat i rigor jurídic.

## ✨ Característiques Principals

- **Anonimització Automàtica**: Sistema de redacció física que detecta i tapa dades personals (DNI, noms, adreces) abans de l'anàlisi.
- **Motor RAG Jurídic**: Base de coneixement amb les 12 casuístiques d'atestats dels Mossos per a garantir una argumentació legal impecable.
- **Interfície Operativa**: Disseny d'alta gamma (Atenea VECO) optimitzat per a la lectura ràpida en entorns realistes.
- **Arquitectura Segura**: Backend independent que actua de cortafuegos per a la API Key.

## 🚀 Desplegament ràpid

El projecte ja està pre-configurat pel desplegament a **Firebase**:

1. **Backend (Functions)**:
   ```bash
   cd backend
   pip install -r requirements.txt
   ```
2. **Desplegament**:
   ```bash
   firebase login
   firebase init  # Selecciona Hosting i Functions
   firebase deploy
   ```

## 📂 Estructura
- `/frontend`: Web UI (Vanilla JS/CSS).
- `/backend`: API FastAPI (Python 3.12).
- `/backend/knowledge_base`: Doctrina jurídica (RAG).

---
Desenvolupat per **Antigravity** per a l'ús dels Mossos d'Esquadra.
