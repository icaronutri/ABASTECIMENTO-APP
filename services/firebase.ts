
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getDatabase, ref, set, onValue, Database, off } from 'firebase/database';
import { AppData, FirebaseConfig } from '../types';

let app: FirebaseApp | undefined;
let db: Database | undefined;

export const initFirebase = (config: FirebaseConfig) => {
  try {
    if (!getApps().length) {
      app = initializeApp(config);
    } else {
      app = getApp();
    }
    db = getDatabase(app);
    return true;
  } catch (error) {
    console.error("Erro ao inicializar Firebase", error);
    return false;
  }
};

export const subscribeToData = (callback: (data: AppData) => void) => {
  if (!db) return;
  const dataRef = ref(db, 'gestor_abastecimento_data');
  
  const listener = onValue(dataRef, (snapshot) => {
    const data = snapshot.val();
    if (data) {
      callback(data);
    }
  });

  return () => off(dataRef, 'value', listener);
};

export const saveDataToCloud = (data: AppData) => {
  if (!db) return;
  // We don't save the config back to the cloud to avoid loops or security issues,
  // we strictly save the business data.
  // Actually, saving the whole object is easiest, but let's exclude config if possible in a real app.
  // For this demo, we save everything to ensure state consistency.
  const dataRef = ref(db, 'gestor_abastecimento_data');
  set(dataRef, data).catch(err => console.error("Erro ao salvar na nuvem", err));
};
