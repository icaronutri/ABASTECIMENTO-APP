
export type Organization = 'AFA' | 'FAYS';
export type FuelType = 'GASOLINA' | 'DIESEL';

export interface DriverInfo {
  postoNome: string;
  saram: string;
  signature: string | null; // Base64 image
}

export interface VehicleInfo {
  descricao: string;
  regFab: string;
  hodometro: string;
  unidade: string;
}

export interface FuelEntry {
  id: string;
  data: string;
  hora: string;
  viatura: VehicleInfo;
  qtdLitros: number;
  motorista: DriverInfo;
  ordemServico: string;
  bico: string;
  abastecedor: string;
}

export interface SheetMetadata {
  responsibleName: string;
  responsibleSaram: string;
  responsibleSignature: string | null; // Base64 image
}

export interface SheetData {
    entries: FuelEntry[];
    metadata: SheetMetadata;
}

export interface Authorization {
  id: string;
  militarNome: string;
  numeroDoc: string;
  unidade: string;
  dataAutorizacao: string;
  observacao: string;
  pdfName?: string; // Simulated file name
}

// Data specific to one organization
export interface OrgData {
    GASOLINA: SheetData;
    DIESEL: SheetData;
    dashboard: {
      dailyMessage: string;
      isUrgent: boolean;
      authorizations: Authorization[];
    };
    // Save the form state (draft) per organization so text isn't lost on switch
    draftEntry: Partial<FuelEntry>; 
}

export interface HistoryItem {
  id: string;
  dateClosed: string;
  organization: Organization;
  sheetType: FuelType;
  totalLiters: number;
  entryCount: number;
  data: SheetData;
}

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface AppData {
    AFA: OrgData;
    FAYS: OrgData;
    history: HistoryItem[];
    firebaseConfig?: FirebaseConfig; // Config saved in local storage
}