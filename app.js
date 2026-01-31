import { auth, db, Timestamp, collection, doc, getDoc, setDoc, updateDoc, query, where, onSnapshot, getDocs, addDoc, serverTimestamp } from './firebase.js';
import { login, logout, getCurrentUser, getCurrentAdminData, isSuperadmin, isAdmin, onAuthChange } from './auth.js';

// État de l'application
let currentRules = null;
let previewData = null;
let bulkPreviewData = null;

// Initialisation au chargement
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
});

// Initialisation de l'application
function initializeApp() {
    setupEventListeners();
    // Initialiser les règles par défaut en mémoire (sans accès Firestore)
    initializeDefaultRules();
    
    // Écouter les changements d'authentification
    onAuthChange((authenticated, adminData) => {
        if (authenticated) {
            // Charger les règles depuis Firestore une fois authentifié
            loadRules();
            showApp(adminData);
        } else {
            showLogin();
        }
    });
}

// Configuration des écouteurs d'événements
function setupEventListeners() {
    // Navigation
    document.getElementById('nav-comptes').addEventListener('click', () => showSection('comptes'));
    document.getElementById('nav-regles').addEventListener('click', () => showSection('regles'));
    document.getElementById('nav-admins').addEventListener('click', () => showSection('admins'));
    document.getElementById('btn-logout').addEventListener('click', handleLogout);
    document.getElementById('btn-login').addEventListener('click', handleLogin);

    // Section Comptes
    document.getElementById('btn-preview-form').addEventListener('click', handlePreviewForm);
    document.getElementById('btn-preview-json').addEventListener('click', handlePreviewJSON);
    document.getElementById('btn-save-preview').addEventListener('click', handleSavePreview);
    document.getElementById('btn-preview-bulk').addEventListener('click', handlePreviewBulk);
    document.getElementById('btn-save-bulk').addEventListener('click', handleSaveBulk);
    document.getElementById('btn-export').addEventListener('click', handleExport);

    // Section Règles
    document.getElementById('btn-save-rules').addEventListener('click', handleSaveRules);

    // Section Admins
    document.getElementById('btn-add-admin').addEventListener('click', handleAddAdmin);
}

// Afficher la page de login
function showLogin() {
    document.getElementById('login-section').classList.remove('hidden');
    document.getElementById('section-comptes').classList.add('hidden');
    document.getElementById('section-regles').classList.add('hidden');
    document.getElementById('section-admins').classList.add('hidden');
    document.getElementById('header').classList.add('hidden');
}

// Afficher l'application
function showApp(adminData) {
    document.getElementById('login-section').classList.add('hidden');
    document.getElementById('header').classList.remove('hidden');
    
    // Afficher les informations utilisateur
    const user = getCurrentUser();
    if (user) {
        document.getElementById('user-info').textContent = `${user.email} (${adminData.role})`;
    }

    // Gérer les permissions UI
    updateUIPermissions(adminData);
    
    // Afficher la section par défaut
    showSection('comptes');
    
    // Charger les données
    loadAccounts();
    if (isSuperadmin()) {
        loadAdmins();
    }
}

// Mettre à jour les permissions UI
function updateUIPermissions(adminData) {
    const isSuper = isSuperadmin();
    
    // Section Règles (superadmin seulement)
    const navRegles = document.getElementById('nav-regles');
    if (isSuper) {
        navRegles.classList.remove('hidden');
    } else {
        navRegles.classList.add('hidden');
    }

    // Section Admins (superadmin seulement)
    const navAdmins = document.getElementById('nav-admins');
    if (isSuper) {
        navAdmins.classList.remove('hidden');
    } else {
        navAdmins.classList.add('hidden');
    }

    // Export (superadmin seulement)
    const exportSection = document.getElementById('export-section');
    if (isSuper) {
        exportSection.classList.remove('hidden');
    } else {
        exportSection.classList.add('hidden');
    }
}

// Afficher une section
function showSection(sectionName) {
    // Masquer toutes les sections
    document.getElementById('section-comptes').classList.add('hidden');
    document.getElementById('section-regles').classList.add('hidden');
    document.getElementById('section-admins').classList.add('hidden');

    // Désactiver tous les boutons de navigation
    document.querySelectorAll('.nav-btn').forEach(btn => {
        if (!btn.classList.contains('logout')) {
            btn.classList.remove('active');
        }
    });

    // Afficher la section demandée
    if (sectionName === 'comptes') {
        document.getElementById('section-comptes').classList.remove('hidden');
        document.getElementById('nav-comptes').classList.add('active');
    } else if (sectionName === 'regles') {
        if (!isSuperadmin()) {
            showError('Accès refusé. Seuls les superadmins peuvent accéder à cette section.');
            showSection('comptes');
            return;
        }
        document.getElementById('section-regles').classList.remove('hidden');
        document.getElementById('nav-regles').classList.add('active');
        loadRulesToForm();
    } else if (sectionName === 'admins') {
        if (!isSuperadmin()) {
            showError('Accès refusé. Seuls les superadmins peuvent accéder à cette section.');
            showSection('comptes');
            return;
        }
        document.getElementById('section-admins').classList.remove('hidden');
        document.getElementById('nav-admins').classList.add('active');
        loadAdmins();
    }
}

// Gestion de la connexion
async function handleLogin() {
    try {
        await login();
        showSuccess('Connexion réussie');
    } catch (error) {
        showError('Erreur de connexion: ' + error.message);
        document.getElementById('login-error').textContent = 'Erreur de connexion: ' + error.message;
    }
}

// Gestion de la déconnexion
async function handleLogout() {
    try {
        await logout();
        showSuccess('Déconnexion réussie');
    } catch (error) {
        showError('Erreur de déconnexion: ' + error.message);
    }
}

// Initialiser les règles par défaut en mémoire
function initializeDefaultRules() {
    if (!currentRules) {
        currentRules = {
            usernameFormat: 'Suc{SucAcc}{first3}>suc{Ref}',
            passwordFormat: '{first2}success{SucAcc}@',
            emailDomain: 'sucadm1.com',
            allowManualDate: false,
            requiredFields: ['firstname', 'lastname', 'lead', 'leg', 'sucAcc', 'ref']
        };
    }
}

// Charger les règles depuis Firestore
async function loadRules() {
    // Vérifier que l'utilisateur est authentifié avant de charger
    if (!isAdmin()) {
        // Utiliser les règles par défaut si non authentifié
        initializeDefaultRules();
        return;
    }

    try {
        const rulesDoc = await getDoc(doc(db, 'settings', 'rules'));
        if (rulesDoc.exists()) {
            currentRules = rulesDoc.data();
        } else {
            // Si le document n'existe pas, créer avec les règles par défaut
            initializeDefaultRules();
            try {
                await setDoc(doc(db, 'settings', 'rules'), currentRules);
            } catch (error) {
                // Si on ne peut pas créer (permissions), on garde les règles par défaut en mémoire
                console.warn('Impossible de créer les règles dans Firestore:', error);
            }
        }
    } catch (error) {
        // En cas d'erreur (permissions, etc.), utiliser les règles par défaut
        console.warn('Erreur chargement règles depuis Firestore, utilisation des règles par défaut:', error);
        initializeDefaultRules();
    }
}

// Charger les règles dans le formulaire
function loadRulesToForm() {
    if (!currentRules) {
        loadRules().then(() => {
            if (currentRules) {
                loadRulesToForm();
            }
        });
        return;
    }

    document.getElementById('input-username-format').value = currentRules.usernameFormat || '';
    document.getElementById('input-password-format').value = currentRules.passwordFormat || '';
    document.getElementById('input-email-domain').value = currentRules.emailDomain || '';
    document.getElementById('input-allow-manual-date').checked = currentRules.allowManualDate || false;
    document.getElementById('input-required-fields').value = (currentRules.requiredFields || []).join(',');
}

// Sauvegarder les règles
async function handleSaveRules() {
    if (!isSuperadmin()) {
        showError('Accès refusé. Seuls les superadmins peuvent modifier les règles.');
        return;
    }

    try {
        const newRules = {
            usernameFormat: document.getElementById('input-username-format').value,
            passwordFormat: document.getElementById('input-password-format').value,
            emailDomain: document.getElementById('input-email-domain').value,
            allowManualDate: document.getElementById('input-allow-manual-date').checked,
            requiredFields: document.getElementById('input-required-fields').value
                .split(',')
                .map(f => f.trim())
                .filter(f => f.length > 0)
        };

        await setDoc(doc(db, 'settings', 'rules'), newRules);
        currentRules = newRules;
        showMessage('Règles enregistrées avec succès', 'success', 'rules-message');
    } catch (error) {
        console.error('Erreur sauvegarde règles:', error);
        showMessage('Erreur lors de la sauvegarde des règles: ' + error.message, 'error', 'rules-message');
    }
}

// Générer les valeurs calculées (username, password, email)
function generateAccountFields(data) {
    if (!currentRules) {
        throw new Error('Les règles ne sont pas chargées');
    }

    const firstname = (data.firstname || '').toLowerCase();
    const lastname = (data.lastname || '').toLowerCase();
    const first3 = firstname.substring(0, 3);
    const last3 = lastname.substring(0, 3);
    const first2 = firstname.substring(0, 2);
    const last2 = lastname.substring(0, 2);
    const SucAcc = data.sucAcc || '';
    const Ref = data.ref || '';

    // Générer username
    let username = currentRules.usernameFormat
        .replace(/{firstname}/g, firstname)
        .replace(/{lastname}/g, lastname)
        .replace(/{first3}/g, first3)
        .replace(/{last3}/g, last3)
        .replace(/{first2}/g, first2)
        .replace(/{last2}/g, last2)
        .replace(/{SucAcc}/g, SucAcc)
        .replace(/{Ref}/g, Ref)
        .replace(/{lead}/g, data.lead || '')
        .replace(/{leg}/g, data.leg || '');

    // Générer password
    let password = currentRules.passwordFormat
        .replace(/{firstname}/g, firstname)
        .replace(/{lastname}/g, lastname)
        .replace(/{first3}/g, first3)
        .replace(/{last3}/g, last3)
        .replace(/{first2}/g, first2)
        .replace(/{last2}/g, last2)
        .replace(/{SucAcc}/g, SucAcc)
        .replace(/{Ref}/g, Ref)
        .replace(/{lead}/g, data.lead || '')
        .replace(/{leg}/g, data.leg || '');

    // Générer email
    const email = `${username}@${currentRules.emailDomain}`;

    return {
        username,
        password,
        email
    };
}

// Valider les données d'un compte
function validateAccountData(data) {
    if (!currentRules) {
        return { valid: false, errors: ['Les règles ne sont pas chargées'] };
    }

    const errors = [];
    const requiredFields = currentRules.requiredFields || [];

    for (const field of requiredFields) {
        if (!data[field] && data[field] !== 0) {
            errors.push(`Le champ "${field}" est obligatoire`);
        }
    }

    // Validation de la date
    if (!currentRules.allowManualDate && !data.displayDate) {
        data.displayDate = new Date().toISOString().split('T')[0];
    }

    return {
        valid: errors.length === 0,
        errors
    };
}

// Prévisualiser depuis le formulaire
function handlePreviewForm() {
    const formData = {
        firstname: document.getElementById('input-firstname').value.trim(),
        middlename: document.getElementById('input-middlename').value.trim() || null,
        lastname: document.getElementById('input-lastname').value.trim(),
        lead: parseInt(document.getElementById('input-lead').value) || null,
        leg: parseInt(document.getElementById('input-leg').value) || null,
        sucAcc: parseInt(document.getElementById('input-sucAcc').value) || null,
        ref: parseInt(document.getElementById('input-ref').value) || null,
        qac: document.getElementById('input-qac').value.trim() || null,
        phone: document.getElementById('input-phone').value.trim() || null,
        displayDate: document.getElementById('input-displayDate').value || null
    };

    previewAccount(formData);
}

// Prévisualiser depuis JSON
function handlePreviewJSON() {
    try {
        const jsonText = document.getElementById('input-json-single').value.trim();
        if (!jsonText) {
            showError('Veuillez entrer un JSON valide');
            return;
        }

        const data = JSON.parse(jsonText);
        previewAccount(data);
    } catch (error) {
        showError('JSON invalide: ' + error.message);
    }
}

// Prévisualiser un compte
function previewAccount(data) {
    const validation = validateAccountData(data);
    
    if (!validation.valid) {
        showError('Erreurs de validation: ' + validation.errors.join(', '));
        previewData = null;
        document.getElementById('preview-section').classList.add('hidden');
        document.getElementById('btn-save-preview').disabled = true;
        return;
    }

    try {
        const generated = generateAccountFields(data);
        previewData = {
            ...data,
            ...generated,
            displayDate: data.displayDate || new Date().toISOString().split('T')[0]
        };

        // Afficher la prévisualisation
        const previewContent = document.getElementById('preview-content');
        previewContent.innerHTML = `
            <div class="preview-item valid">
                <h4>Prévisualisation du compte</h4>
                ${Object.entries(previewData).map(([key, value]) => `
                    <div class="field">
                        <span class="field-label">${key}:</span>
                        <span class="field-value">${value !== null && value !== undefined ? value : ''}</span>
                    </div>
                `).join('')}
            </div>
        `;

        document.getElementById('preview-section').classList.remove('hidden');
        document.getElementById('btn-save-preview').disabled = false;
    } catch (error) {
        showError('Erreur lors de la génération: ' + error.message);
        previewData = null;
        document.getElementById('btn-save-preview').disabled = true;
    }
}

// Sauvegarder la prévisualisation
async function handleSavePreview() {
    if (!isAdmin()) {
        showError('Vous devez être connecté pour sauvegarder');
        return;
    }

    if (!previewData) {
        showError('Aucune donnée à sauvegarder');
        return;
    }

    try {
        const user = getCurrentUser();
        const accountData = {
            ...previewData,
            createdAt: serverTimestamp(),
            createdBy: user.email
        };

        await addDoc(collection(db, 'accounts'), accountData);
        
        showSuccess('Compte enregistré avec succès');
        previewData = null;
        document.getElementById('preview-section').classList.add('hidden');
        document.getElementById('btn-save-preview').disabled = true;
        
        // Réinitialiser le formulaire
        document.getElementById('form-create-account').reset();
        document.getElementById('input-json-single').value = '';
    } catch (error) {
        console.error('Erreur sauvegarde compte:', error);
        showError('Erreur lors de la sauvegarde: ' + error.message);
    }
}

// Prévisualiser l'import en masse
function handlePreviewBulk() {
    try {
        const jsonText = document.getElementById('input-json-bulk').value.trim();
        if (!jsonText) {
            showError('Veuillez entrer un JSON valide');
            return;
        }

        const dataArray = JSON.parse(jsonText);
        if (!Array.isArray(dataArray)) {
            showError('Le JSON doit être un tableau');
            return;
        }

        const previews = [];
        const errors = [];

        dataArray.forEach((data, index) => {
            const validation = validateAccountData(data);
            
            if (!validation.valid) {
                errors.push({
                    index: index + 1,
                    data,
                    errors: validation.errors
                });
                previews.push({
                    index: index + 1,
                    data: null,
                    generated: null,
                    valid: false,
                    errors: validation.errors
                });
            } else {
                try {
                    const generated = generateAccountFields(data);
                    const accountData = {
                        ...data,
                        ...generated,
                        displayDate: data.displayDate || new Date().toISOString().split('T')[0]
                    };
                    previews.push({
                        index: index + 1,
                        data: accountData,
                        generated,
                        valid: true,
                        errors: []
                    });
                } catch (error) {
                    errors.push({
                        index: index + 1,
                        data,
                        errors: [error.message]
                    });
                    previews.push({
                        index: index + 1,
                        data: null,
                        generated: null,
                        valid: false,
                        errors: [error.message]
                    });
                }
            }
        });

        bulkPreviewData = previews.filter(p => p.valid);

        // Afficher la prévisualisation
        const previewContent = document.getElementById('preview-bulk-content');
        previewContent.innerHTML = `
            <p><strong>Total:</strong> ${dataArray.length} entrées | 
            <strong>Valides:</strong> ${bulkPreviewData.length} | 
            <strong>Invalides:</strong> ${errors.length}</p>
            ${previews.map(preview => `
                <div class="preview-item ${preview.valid ? 'valid' : 'invalid'}">
                    <h4>Ligne ${preview.index} ${preview.valid ? '✓' : '✗'}</h4>
                    ${preview.valid ? `
                        ${Object.entries(preview.data).map(([key, value]) => `
                            <div class="field">
                                <span class="field-label">${key}:</span>
                                <span class="field-value">${value !== null && value !== undefined ? value : ''}</span>
                            </div>
                        `).join('')}
                    ` : `
                        <div class="error-message">
                            Erreurs: ${preview.errors.join(', ')}
                        </div>
                    `}
                </div>
            `).join('')}
        `;

        document.getElementById('preview-bulk-section').classList.remove('hidden');
        document.getElementById('btn-save-bulk').disabled = bulkPreviewData.length === 0;
    } catch (error) {
        showError('Erreur lors de la prévisualisation: ' + error.message);
        bulkPreviewData = null;
        document.getElementById('btn-save-bulk').disabled = true;
    }
}

// Sauvegarder l'import en masse
async function handleSaveBulk() {
    if (!isAdmin()) {
        showError('Vous devez être connecté pour importer');
        return;
    }

    if (!bulkPreviewData || bulkPreviewData.length === 0) {
        showError('Aucune donnée valide à importer');
        return;
    }

    try {
        const user = getCurrentUser();
        let successCount = 0;
        let errorCount = 0;

        for (const preview of bulkPreviewData) {
            try {
                const accountData = {
                    ...preview.data,
                    createdAt: serverTimestamp(),
                    createdBy: user.email
                };
                await addDoc(collection(db, 'accounts'), accountData);
                successCount++;
            } catch (error) {
                console.error(`Erreur import ligne ${preview.index}:`, error);
                errorCount++;
            }
        }

        showSuccess(`${successCount} compte(s) importé(s) avec succès${errorCount > 0 ? `, ${errorCount} erreur(s)` : ''}`);
        bulkPreviewData = null;
        document.getElementById('preview-bulk-section').classList.add('hidden');
        document.getElementById('input-json-bulk').value = '';
        document.getElementById('btn-save-bulk').disabled = true;
    } catch (error) {
        console.error('Erreur import en masse:', error);
        showError('Erreur lors de l\'import: ' + error.message);
    }
}

// Exporter tous les comptes
async function handleExport() {
    if (!isSuperadmin()) {
        showError('Accès refusé. Seuls les superadmins peuvent exporter.');
        return;
    }

    try {
        const accountsSnapshot = await getDocs(collection(db, 'accounts'));
        const accounts = [];
        
        accountsSnapshot.forEach(doc => {
            const data = doc.data();
            // Convertir les timestamps en dates ISO
            const account = { ...data };
            if (account.createdAt && account.createdAt.toDate) {
                account.createdAt = account.createdAt.toDate().toISOString();
            }
            accounts.push(account);
        });

        const json = JSON.stringify(accounts, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `accounts_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        showSuccess(`${accounts.length} compte(s) exporté(s)`);
    } catch (error) {
        console.error('Erreur export:', error);
        showError('Erreur lors de l\'export: ' + error.message);
    }
}

// Charger et afficher les comptes en temps réel
function loadAccounts() {
    const accountsList = document.getElementById('accounts-list');
    accountsList.innerHTML = '<p class="loading">Chargement...</p>';

    const unsubscribe = onSnapshot(collection(db, 'accounts'), (snapshot) => {
        if (snapshot.empty) {
            accountsList.innerHTML = '<p>Aucun compte enregistré</p>';
            return;
        }

        accountsList.innerHTML = '';
        snapshot.forEach(doc => {
            const data = doc.data();
            const accountItem = document.createElement('div');
            accountItem.className = 'account-item';
            
            const fields = ['displayDate', 'firstname', 'middlename', 'lastname', 'lead', 'leg', 'sucAcc', 'ref', 'qac', 'phone', 'username', 'password', 'email', 'createdBy'];
            
            accountItem.innerHTML = fields.map(field => {
                const value = data[field];
                if (value === null || value === undefined) return '';
                return `
                    <div class="field">
                        <span class="field-label">${field}:</span>
                        <span class="field-value">${value}</span>
                    </div>
                `;
            }).filter(html => html).join('');

            accountsList.appendChild(accountItem);
        });
    }, (error) => {
        console.error('Erreur chargement comptes:', error);
        accountsList.innerHTML = '<p class="error-message">Erreur lors du chargement des comptes</p>';
    });
}

// Charger et afficher les admins en temps réel
function loadAdmins() {
    const adminsList = document.getElementById('admins-list');
    adminsList.innerHTML = '<p class="loading">Chargement...</p>';

    const unsubscribe = onSnapshot(collection(db, 'admins'), (snapshot) => {
        if (snapshot.empty) {
            adminsList.innerHTML = '<p>Aucun admin enregistré</p>';
            return;
        }

        adminsList.innerHTML = '';
        snapshot.forEach(docSnap => {
            const data = docSnap.data();
            const email = docSnap.id;
            const adminItem = document.createElement('div');
            adminItem.className = 'admin-item';
            
            adminItem.innerHTML = `
                <div class="field">
                    <span class="field-label">Email:</span>
                    <span class="field-value">${email}</span>
                </div>
                <div class="field">
                    <span class="field-label">Rôle:</span>
                    <span class="role-badge ${data.role}">${data.role}</span>
                </div>
                <div class="field">
                    <span class="field-label">Statut:</span>
                    <span class="status-badge ${data.active ? 'active' : 'inactive'}">${data.active ? 'Actif' : 'Inactif'}</span>
                </div>
                <div class="actions">
                    <button class="btn btn-secondary" onclick="app.toggleAdminStatus('${email}', ${!data.active})">
                        ${data.active ? 'Désactiver' : 'Activer'}
                    </button>
                    ${data.role !== 'superadmin' ? `
                        <button class="btn btn-danger" onclick="app.deleteAdmin('${email}')">
                            Supprimer
                        </button>
                    ` : ''}
                </div>
            `;

            adminsList.appendChild(adminItem);
        });
    }, (error) => {
        console.error('Erreur chargement admins:', error);
        adminsList.innerHTML = '<p class="error-message">Erreur lors du chargement des admins</p>';
    });
}

// Ajouter un admin
async function handleAddAdmin() {
    if (!isSuperadmin()) {
        showError('Accès refusé. Seuls les superadmins peuvent ajouter des admins.');
        return;
    }

    const email = document.getElementById('input-admin-email').value.trim();
    const role = document.getElementById('select-admin-role').value;

    if (!email) {
        showMessage('Veuillez entrer un email', 'error', 'add-admin-message');
        return;
    }

    try {
        const adminData = {
            email: email,
            role: role,
            active: true,
            createdAt: serverTimestamp()
        };

        await setDoc(doc(db, 'admins', email), adminData);
        showMessage('Admin ajouté avec succès', 'success', 'add-admin-message');
        document.getElementById('form-add-admin').reset();
    } catch (error) {
        console.error('Erreur ajout admin:', error);
        showMessage('Erreur lors de l\'ajout: ' + error.message, 'error', 'add-admin-message');
    }
}

// Basculer le statut d'un admin
async function toggleAdminStatus(email, newStatus) {
    if (!isSuperadmin()) {
        showError('Accès refusé. Seuls les superadmins peuvent modifier les admins.');
        return;
    }

    try {
        await updateDoc(doc(db, 'admins', email), {
            active: newStatus
        });
        showSuccess(`Admin ${newStatus ? 'activé' : 'désactivé'} avec succès`);
    } catch (error) {
        console.error('Erreur modification admin:', error);
        showError('Erreur lors de la modification: ' + error.message);
    }
}

// Supprimer un admin
async function deleteAdmin(email) {
    if (!isSuperadmin()) {
        showError('Accès refusé. Seuls les superadmins peuvent supprimer des admins.');
        return;
    }

    if (email === getCurrentUser().email) {
        showError('Vous ne pouvez pas supprimer votre propre compte');
        return;
    }

    if (!confirm(`Êtes-vous sûr de vouloir supprimer l'admin ${email} ?`)) {
        return;
    }

    try {
        // Note: Firestore ne permet pas de supprimer directement, on désactive
        await updateDoc(doc(db, 'admins', email), {
            active: false
        });
        showSuccess('Admin désactivé avec succès');
    } catch (error) {
        console.error('Erreur suppression admin:', error);
        showError('Erreur lors de la suppression: ' + error.message);
    }
}

// Exposer les fonctions pour les onclick dans le HTML
window.app = {
    toggleAdminStatus,
    deleteAdmin
};

// Fonctions utilitaires pour les messages
function showMessage(message, type, elementId) {
    const element = document.getElementById(elementId);
    if (element) {
        element.textContent = message;
        element.className = `message ${type}`;
        setTimeout(() => {
            element.textContent = '';
            element.className = 'message';
        }, 5000);
    }
}

function showSuccess(message) {
    showGlobalMessage(message, 'success');
}

function showError(message) {
    showGlobalMessage(message, 'error');
}

function showGlobalMessage(message, type) {
    const globalMessage = document.getElementById('global-message');
    globalMessage.textContent = message;
    globalMessage.className = `global-message message ${type}`;
    setTimeout(() => {
        globalMessage.textContent = '';
        globalMessage.className = 'global-message';
    }, 5000);
}
