import { auth, db, googleProvider, doc, getDoc, signInWithPopup, signOut, onAuthStateChanged } from './firebase.js';

let currentUser = null;
let currentAdminData = null;
let authCallbacks = [];

// Écouter les changements d'authentification
onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (user) {
        // Vérifier si l'utilisateur est un admin autorisé
        try {
            const adminDoc = await getDoc(doc(db, 'admins', user.email));
            if (adminDoc.exists() && adminDoc.data().active === true) {
                currentAdminData = adminDoc.data();
                notifyAuthCallbacks(true, currentAdminData);
            } else {
                currentAdminData = null;
                notifyAuthCallbacks(false, null);
            }
        } catch (error) {
            console.error('Erreur vérification admin:', error);
            currentAdminData = null;
            notifyAuthCallbacks(false, null);
        }
    } else {
        currentAdminData = null;
        notifyAuthCallbacks(false, null);
    }
});

// Fonction de connexion
async function login() {
    try {
        await signInWithPopup(auth, googleProvider);
    } catch (error) {
        console.error('Erreur de connexion:', error);
        throw error;
    }
}

// Fonction de déconnexion
async function logout() {
    try {
        await signOut(auth);
    } catch (error) {
        console.error('Erreur de déconnexion:', error);
        throw error;
    }
}

// Obtenir l'utilisateur actuel
function getCurrentUser() {
    return currentUser;
}

// Obtenir les données admin actuelles
function getCurrentAdminData() {
    return currentAdminData;
}

// Vérifier si l'utilisateur est superadmin
function isSuperadmin() {
    return currentAdminData && currentAdminData.role === 'superadmin';
}

// Vérifier si l'utilisateur est admin (admin ou superadmin)
function isAdmin() {
    return currentAdminData !== null;
}

// S'abonner aux changements d'authentification
function onAuthChange(callback) {
    authCallbacks.push(callback);
    // Appeler immédiatement avec l'état actuel
    callback(isAdmin(), currentAdminData);
}

// Notifier tous les callbacks
function notifyAuthCallbacks(isAuthenticated, adminData) {
    authCallbacks.forEach(callback => {
        try {
            callback(isAuthenticated, adminData);
        } catch (error) {
            console.error('Erreur dans callback auth:', error);
        }
    });
}

export { login, logout, getCurrentUser, getCurrentAdminData, isSuperadmin, isAdmin, onAuthChange };
