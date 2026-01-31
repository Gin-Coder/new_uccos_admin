// Cloud Function pour définir automatiquement les custom claims avec l'email
// À déployer dans Firebase Functions
// 
// Installation:
// 1. npm install -g firebase-tools
// 2. firebase login
// 3. firebase init functions
// 4. Copier ce code dans functions/index.js
// 5. firebase deploy --only functions

const functions = require('firebase-functions');
const admin = require('firebase-admin');
admin.initializeApp();

// Définir les custom claims avec l'email lors de la connexion
exports.setCustomClaims = functions.auth.user().onCreate(async (user) => {
  try {
    // Vérifier si l'utilisateur est dans la collection admins
    const adminDoc = await admin.firestore().collection('admins').doc(user.email).get();
    
    if (adminDoc.exists && adminDoc.data().active) {
      // Définir les custom claims avec l'email et le rôle
      const customClaims = {
        email: user.email,
        role: adminDoc.data().role
      };
      
      await admin.auth().setCustomUserClaims(user.uid, customClaims);
      console.log(`Custom claims définis pour ${user.email}`);
    }
  } catch (error) {
    console.error('Erreur lors de la définition des custom claims:', error);
  }
});

// Mettre à jour les custom claims si l'admin est modifié
exports.updateCustomClaims = functions.firestore
  .document('admins/{email}')
  .onWrite(async (change, context) => {
    try {
      const email = context.params.email;
      const adminData = change.after.exists ? change.after.data() : null;
      
      // Trouver l'utilisateur par email
      const userRecord = await admin.auth().getUserByEmail(email);
      
      if (adminData && adminData.active) {
        const customClaims = {
          email: email,
          role: adminData.role
        };
        await admin.auth().setCustomUserClaims(userRecord.uid, customClaims);
        console.log(`Custom claims mis à jour pour ${email}`);
      } else {
        // Supprimer les custom claims si l'admin est désactivé
        await admin.auth().setCustomUserClaims(userRecord.uid, null);
        console.log(`Custom claims supprimés pour ${email}`);
      }
    } catch (error) {
      console.error('Erreur lors de la mise à jour des custom claims:', error);
    }
  });
