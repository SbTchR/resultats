// Remplissez ces valeurs avec la configuration de votre projet Firebase
// (Console Firebase > Paramètres du projet > Vos apps > Config SDK Web)
// Pour un test rapide, créez un projet avec Firestore et ajoutez votre domaine GitHub Pages
// dans les origines autorisées (Authentication n'est pas requise pour ce flux public).

window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCpbt8Troh_P_gXFcYefXOrpAQl37JQ12c",
  authDomain: "resultats-4deec.firebaseapp.com-projet__.firebaseapp.com",
  projectId: "resultats-4deec",
  // Les deux champs suivants ne sont pas strictement nécessaires pour Firestore
  storageBucket: "resultats-4deec.firebasestorage.app",
  messagingSenderId: "903991511347",
  appId: "1:903991511347:web:4f807eb1076d3b9bb9d646",
};

// Règles Firestore recommandées (à adapter):
// match /databases/{database}/documents {
//   match /sessions/{id} {
//     allow read, write: if true; // Démo uniquement (public). Restreignez si besoin.
//   }
// }

