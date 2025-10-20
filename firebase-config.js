// Remplissez ces valeurs avec la configuration de votre projet Firebase
// (Console Firebase > Paramètres du projet > Vos apps > Config SDK Web)
// Pour un test rapide, créez un projet avec Firestore et ajoutez votre domaine GitHub Pages
// dans les origines autorisées (Authentication n'est pas requise pour ce flux public).

window.FIREBASE_CONFIG = {
  apiKey: "__VOTRE_API_KEY__",
  authDomain: "__votre-projet__.firebaseapp.com",
  projectId: "__votre-projet__",
  // Les deux champs suivants ne sont pas strictement nécessaires pour Firestore
  storageBucket: "__votre-projet__.appspot.com",
  messagingSenderId: "",
  appId: "",
};

// Règles Firestore recommandées (à adapter):
// match /databases/{database}/documents {
//   match /sessions/{id} {
//     allow read, write: if true; // Démo uniquement (public). Restreignez si besoin.
//   }
// }

