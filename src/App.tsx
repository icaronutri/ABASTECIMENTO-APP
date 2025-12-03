import React, { useState, useEffect, useRef } from 'react';
import { 
  Plus, Trash2, Printer, FileText, Fuel, PenTool, RotateCcw, 
  LayoutDashboard, History, AlertTriangle, FileUp, Bell, Search, Archive,
  Save, Share2, LogOut, Building2, Plane, Tractor, Settings, Cloud, CloudOff, Wifi, WifiOff,
  HelpCircle
} from 'lucide-react';
import { FuelType, FuelEntry, SheetMetadata, AppData, Authorization, Organization, OrgData, FirebaseConfig } from './types';
import { generateFuelSheetPDF, getFuelSheetDoc } from './services/pdfService';
import SignatureModal from './components/SignatureModal';
import { Input } from './components/Input';
import { initFirebase, subscribeToData, saveDataToCloud } from './services/firebase';

const generateId = () => Math.random().toString(36).substr(2, 9);

const emptyMetadata: SheetMetadata = {
  responsibleName: '',
  responsibleSaram: '',
  responsibleSignature: null,
};

const defaultDraftEntry: Partial<FuelEntry> = {
    data: new Date().toISOString().split('T')[0],
    hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    viatura: { descricao: '', regFab: '', hodometro: '', unidade: '' },
    motorista: { postoNome: '', saram: '', signature: null },
    qtdLitros: 0,
    ordemServico: '',
    bico: '',
    abastecedor: '',
};

const initialOrgData: OrgData = {
    GASOLINA: { entries: [], metadata: { ...emptyMetadata } },
    DIESEL: { entries: [], metadata: { ...emptyMetadata } },
    dashboard: {
        dailyMessage: '',
        isUrgent: false,
        authorizations: []
    },
    draftEntry: JSON.parse(JSON.stringify(defaultDraftEntry))
};

const initialAppState: AppData = {
  AFA: JSON.parse(JSON.stringify(initialOrgData)),
  FAYS: JSON.parse(JSON.stringify(initialOrgData)),
  history: []
};

type ViewMode = 'FUELING' | 'DASHBOARD' | 'HISTORY' | 'SETTINGS';
type SyncStatus = 'offline' | 'connected' | 'error';

const App: React.FC = () => {
  // --- State ---
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [view, setView] = useState<ViewMode>('FUELING');
  const [activeTab, setActiveTab] = useState<FuelType>('GASOLINA');
  const [appData, setAppData] = useState<AppData>(initialAppState);
  
  // Sync State
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('offline');
  const isRemoteUpdate = useRef(false);
  const [configInput, setConfigInput] = useState('');

  // Modal States
  const [isDriverSigModalOpen, setIsDriverSigModalOpen] = useState(false);
  const [isResponsibleSigModalOpen, setIsResponsibleSigModalOpen] = useState(false);

  // Auth Form State (Local is fine for this as it's quick entry)
  const [newAuth, setNewAuth] = useState<Partial<Authorization>>({
    militarNome: '',
    numeroDoc: '',
    unidade: '',
    dataAutorizacao: new Date().toISOString().split('T')[0],
    observacao: '',
    pdfName: ''
  });

  // --- Persistence & Sync Logic ---

  // 1. Load from LocalStorage on mount
  useEffect(() => {
    const savedData = localStorage.getItem('fuelApp_v5');
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        if (parsed.AFA && parsed.FAYS) {
            const mergedAFA = { ...initialOrgData, ...parsed.AFA, draftEntry: parsed.AFA.draftEntry || initialOrgData.draftEntry };
            const mergedFAYS = { ...initialOrgData, ...parsed.FAYS, draftEntry: parsed.FAYS.draftEntry || initialOrgData.draftEntry };
            const loadedData = { ...parsed, AFA: mergedAFA, FAYS: mergedFAYS };
            setAppData(loadedData);
            
            // Auto-connect if config exists
            if (loadedData.firebaseConfig) {
                connectToCloud(loadedData.firebaseConfig);
            }
        }
      } catch (e) {
        console.error("Failed to load state", e);
      }
    }
  }, []);

  // 2. Save to LocalStorage on change
  useEffect(() => {
    localStorage.setItem('fuelApp_v5', JSON.stringify(appData));
    
    // 3. Save to Cloud if connected (and not a remote update)
    if (syncStatus === 'connected' && !isRemoteUpdate.current) {
         // Debounce could be added here for performance, but for now we save directly
         const { firebaseConfig, ...dataToSave } = appData; // Optional: exclude config from DB if desired, but we keep simple
         saveDataToCloud(appData);
    }
    // Reset flag
    if (isRemoteUpdate.current) {
        isRemoteUpdate.current = false;
    }
  }, [appData, syncStatus]);

  const connectToCloud = (config: FirebaseConfig) => {
      const success = initFirebase(config);
      if (success) {
          setSyncStatus('connected');
          // Subscribe
          subscribeToData((newData) => {
              isRemoteUpdate.current = true;
              setAppData(prev => ({
                  ...newData,
                  firebaseConfig: prev.firebaseConfig // Keep local config if cloud doesn't have it or to be safe
              }));
          });
      } else {
          setSyncStatus('error');
      }
  };

  const handleSaveConfig = () => {
      const input = configInput.trim();
      
      // Check for common mistake: Pasting VAPID Key (starts with BP...) instead of Config Object
      if (input.startsWith('BP') && !input.includes('{')) {
        alert("Ops! Parece que você copiou a chave 'Web Push Certificates' (Cloud Messaging).\n\nPara a sincronização funcionar, precisamos do OBJETO DE CONFIGURAÇÃO que fica na aba 'Geral'.\n\nEle se parece com isso:\n{\n  \"apiKey\": \"...\",\n  \"databaseURL\": \"...\"\n}");
        return;
      }

      try {
          // Allow user to paste the full 'const firebaseConfig = { ... }' string or just the object
          let jsonStr = input;
          if (input.includes('=')) {
             jsonStr = input.substring(input.indexOf('=') + 1).trim();
             if (jsonStr.endsWith(';')) jsonStr = jsonStr.slice(0, -1);
          }

          const config = JSON.parse(jsonStr);
          
          if (!config.databaseURL && !config.projectId) {
             throw new Error("Configuração incompleta");
          }

          setAppData(prev => ({ ...prev, firebaseConfig: config }));
          connectToCloud(config);
          alert("Configuração salva! Tentando conectar...");
      } catch (e) {
          alert("Formato inválido.\n\nCertifique-se de copiar o objeto JSON completo das configurações do projeto no Firebase (Aba Geral > Role até o fim > Firebase SDK snippet > Config).");
      }
  };

  const disconnectCloud = () => {
      setAppData(prev => {
          const { firebaseConfig, ...rest } = prev;
          return rest as AppData;
      });
      setSyncStatus('offline');
      window.location.reload(); // Simple way to clear connections
  };

  // --- Helpers to access current context ---
  const currentOrgData = selectedOrg ? appData[selectedOrg] : null;
  const currentSheet = currentOrgData ? currentOrgData[activeTab] : null;
  const currentDashboard = currentOrgData ? currentOrgData.dashboard : null;
  const currentDraft = currentOrgData?.draftEntry || defaultDraftEntry;

  // --- Handlers: Fueling ---

  const handleEntryChange = (field: string, value: any, nested?: string) => {
    if (!selectedOrg) return;

    setAppData(prev => {
        const orgData = prev[selectedOrg];
        const currentDraft = orgData.draftEntry;
        
        let updatedDraft: any = { ...currentDraft };

        if (nested) {
             updatedDraft = {
                ...updatedDraft,
                [field]: {
                    ...(updatedDraft[field as keyof FuelEntry] as object),
                    [nested]: value
                }
             };
        } else {
            updatedDraft[field] = value;
        }

        return {
            ...prev,
            [selectedOrg]: {
                ...orgData,
                draftEntry: updatedDraft
            }
        };
    });
  };

  const addEntry = () => {
    if (!selectedOrg) return;
    
    if (!currentDraft.viatura?.descricao || !currentDraft.qtdLitros || !currentDraft.motorista?.postoNome) {
      alert('Por favor, preencha pelo menos a Viatura, Qtd Litros e Motorista.');
      return;
    }

    const entry: FuelEntry = {
      id: generateId(),
      data: currentDraft.data!,
      hora: currentDraft.hora!,
      viatura: currentDraft.viatura as any,
      motorista: currentDraft.motorista as any,
      qtdLitros: Number(currentDraft.qtdLitros),
      ordemServico: currentDraft.ordemServico || '',
      bico: currentDraft.bico || '',
      abastecedor: currentDraft.abastecedor || '',
    };

    setAppData(prev => ({
      ...prev,
      [selectedOrg]: {
        ...prev[selectedOrg],
        [activeTab]: {
          ...prev[selectedOrg][activeTab],
          entries: [...prev[selectedOrg][activeTab].entries, entry]
        },
        draftEntry: {
            ...defaultDraftEntry,
            data: currentDraft.data,
            hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
            abastecedor: currentDraft.abastecedor 
        }
      }
    }));
  };

  const removeEntry = (id: string) => {
    if (!selectedOrg) return;
    setAppData(prev => ({
        ...prev,
        [selectedOrg]: {
            ...prev[selectedOrg],
            [activeTab]: {
                ...prev[selectedOrg][activeTab],
                entries: prev[selectedOrg][activeTab].entries.filter(e => e.id !== id)
            }
        }
    }));
  };

  const archiveAndClearSheet = async () => {
    if (!selectedOrg || !currentSheet || currentSheet.entries.length === 0) return;
    
    if (confirm(`Deseja finalizar a folha de ${activeTab} (${selectedOrg}), salvar no histórico e exportar o PDF?`)) {
      
      const currentEntries = currentSheet.entries;
      const currentMetadata = currentSheet.metadata;
      const dateStr = new Date().toISOString().split('T')[0];
      const fileName = `GestorAbast_${selectedOrg}_${dateStr}_${activeTab}.pdf`;
      
      const doc = getFuelSheetDoc(currentEntries, activeTab, currentMetadata, selectedOrg, undefined);
      
      const historyItem = {
        id: generateId(),
        dateClosed: new Date().toISOString(),
        organization: selectedOrg,
        sheetType: activeTab,
        totalLiters: currentEntries.reduce((acc, e) => acc + (Number(e.qtdLitros)||0), 0),
        entryCount: currentEntries.length,
        data: currentSheet
      };

      setAppData(prev => ({
        ...prev,
        history: [historyItem, ...prev.history],
        [selectedOrg]: {
          ...prev[selectedOrg],
          [activeTab]: {
            entries: [],
            metadata: { ...emptyMetadata }
          }
        }
      }));

      try {
        const pdfBlob = doc.output('blob');
        const file = new File([pdfBlob], fileName, { type: 'application/pdf' });

        // Check if device supports sharing FILES (some only support sharing text/urls)
        // navigator.canShare is the robust check
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `Folha ${selectedOrg} ${activeTab}`,
            text: `Segue folha de ${selectedOrg} - ${activeTab} do dia ${dateStr}.`
          });
        } else {
          // Fallback to direct download
          doc.save(fileName);
        }
      } catch (err) {
        console.error("Error sharing, falling back to download", err);
        doc.save(fileName); 
      }
    }
  };

  const updateMetadata = (field: keyof SheetMetadata, value: string | null) => {
      if (!selectedOrg) return;
      setAppData(prev => ({
          ...prev,
          [selectedOrg]: {
              ...prev[selectedOrg],
              [activeTab]: {
                  ...prev[selectedOrg][activeTab],
                  metadata: {
                      ...prev[selectedOrg][activeTab].metadata,
                      [field]: value
                  }
              }
          }
      }));
  };

  // --- Handlers: Dashboard ---

  const updateDashboard = (field: keyof OrgData['dashboard'], value: any) => {
      if (!selectedOrg) return;
      setAppData(prev => ({
          ...prev,
          [selectedOrg]: {
              ...prev[selectedOrg],
              dashboard: {
                  ...prev[selectedOrg].dashboard,
                  [field]: value
              }
          }
      }));
  };

  const addAuthorization = () => {
    if(!selectedOrg || !newAuth.militarNome || !newAuth.numeroDoc) return alert("Preencha nome e documento");
    
    const auth: Authorization = {
      id: generateId(),
      militarNome: newAuth.militarNome!,
      numeroDoc: newAuth.numeroDoc!,
      unidade: newAuth.unidade || '',
      dataAutorizacao: newAuth.dataAutorizacao!,
      observacao: newAuth.observacao || '',
      pdfName: newAuth.pdfName
    };

    setAppData(prev => ({
      ...prev,
      [selectedOrg]: {
        ...prev[selectedOrg],
        dashboard: {
            ...prev[selectedOrg].dashboard,
            authorizations: [auth, ...prev[selectedOrg].dashboard.authorizations]
        }
      }
    }));

    setNewAuth({ militarNome: '', numeroDoc: '', unidade: '', dataAutorizacao: new Date().toISOString().split('T')[0], observacao: '', pdfName: '' });
  };

  const removeAuthorization = (id: string) => {
    if (!selectedOrg) return;
    setAppData(prev => ({
      ...prev,
      [selectedOrg]: {
        ...prev[selectedOrg],
        dashboard: {
            ...prev[selectedOrg].dashboard,
            authorizations: prev[selectedOrg].dashboard.authorizations.filter(a => a.id !== id)
        }
      }
    }));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if(e.target.files && e.target.files[0]) {
      setNewAuth(prev => ({...prev, pdfName: e.target.files![0].name}));
    }
  };

  // --- Handlers: Signature ---

  const openDriverSignature = () => setIsDriverSigModalOpen(true);
  const saveDriverSignature = (sig: string) => handleEntryChange('motorista', sig, 'signature');
  const openResponsibleSignature = () => setIsResponsibleSigModalOpen(true);
  const saveResponsibleSignature = (sig: string) => updateMetadata('responsibleSignature', sig);

  const handleGeneratePDF = (sheetData?: any, type?: FuelType, org?: Organization) => {
    const dataToUse = sheetData || currentSheet;
    const typeToUse = type || activeTab;
    const orgToUse = org || selectedOrg;
    if(!dataToUse || !orgToUse) return;

    generateFuelSheetPDF(dataToUse.entries, typeToUse, dataToUse.metadata, orgToUse, undefined);
  };

  // --- View Renderers ---

  const renderLandingPage = () => (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-6 relative">
       {/* Settings Button on Landing */}
       <button 
         onClick={() => { setSelectedOrg('AFA'); setView('SETTINGS'); }} // Hack to enter app then switch to settings
         className="absolute top-6 right-6 p-2 text-gray-400 hover:text-gray-600"
       >
         <Settings size={24} />
       </button>

       <div className="max-w-md w-full space-y-8">
          <div className="text-center">
             <div className="mx-auto h-16 w-16 bg-blue-600 rounded-full flex items-center justify-center text-white mb-4 shadow-lg">
                <Fuel size={32} />
             </div>
             <h1 className="text-3xl font-extrabold text-gray-900">Gestor de Abastecimento</h1>
             <p className="mt-2 text-gray-600">Selecione a unidade para continuar</p>
             {syncStatus === 'connected' && (
                 <span className="inline-flex items-center gap-1 mt-2 px-2 py-1 rounded-full bg-green-100 text-green-700 text-xs font-bold">
                     <Wifi size={12} /> Online (Sincronizado)
                 </span>
             )}
          </div>

          <div className="grid grid-cols-1 gap-4 mt-8">
             <button 
               onClick={() => setSelectedOrg('AFA')}
               className="group relative bg-white p-6 rounded-2xl shadow-md border-2 border-transparent hover:border-blue-500 transition-all flex flex-col items-center gap-4"
             >
                <div className="w-32 h-32 bg-blue-50 rounded-full flex items-center justify-center text-blue-500">
                    <Plane size={64} />
                </div>
                <span className="text-xl font-bold text-gray-800 group-hover:text-blue-600">ACADEMIA DA FORÇA AÉREA</span>
             </button>

             <button 
               onClick={() => setSelectedOrg('FAYS')}
               className="group relative bg-white p-6 rounded-2xl shadow-md border-2 border-transparent hover:border-orange-500 transition-all flex flex-col items-center gap-4"
             >
                <div className="w-32 h-32 bg-orange-50 rounded-full flex items-center justify-center text-orange-500">
                    <Tractor size={64} />
                </div>
                <span className="text-xl font-bold text-gray-800 group-hover:text-orange-600">FAZENDA DA AERONÁUTICA</span>
             </button>
          </div>
          
          <div className="mt-12 text-center">
             <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest">
               DESENVOLVIDO POR 2º SGT SEM ÍCARO GARCIA
             </p>
          </div>
       </div>
    </div>
  );

  const renderSettingsView = () => (
      <div className="pb-32 space-y-6">
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center gap-3 mb-4">
                  <div className="p-3 bg-blue-50 text-blue-600 rounded-full">
                    {syncStatus === 'connected' ? <Cloud size={24} /> : <CloudOff size={24} />}
                  </div>
                  <div>
                      <h2 className="text-lg font-bold text-gray-900">Sincronização em Nuvem</h2>
                      <p className="text-sm text-gray-500">
                          {syncStatus === 'connected' 
                           ? 'Conectado ao Firebase. As atualizações são em tempo real.' 
                           : 'Modo Offline. Os dados estão salvos apenas neste dispositivo.'}
                      </p>
                  </div>
              </div>

              {syncStatus !== 'connected' ? (
                  <div className="space-y-4">
                      <div className="bg-yellow-50 p-4 rounded-lg text-sm text-yellow-800 border border-yellow-100">
                          <h4 className="font-bold flex items-center gap-2 mb-2"><HelpCircle size={16}/> Como Conectar:</h4>
                          <ol className="list-decimal list-inside space-y-2 text-xs md:text-sm">
                              <li>Acesse o <strong>Firebase Console</strong> do seu projeto.</li>
                              <li>Clique na engrenagem <Settings size={12} className="inline"/> e vá em <strong>Configurações do projeto</strong>.</li>
                              <li>Certifique-se de estar na aba <strong>Geral</strong> (não na Cloud Messaging).</li>
                              <li>Role a página até o final, na seção "Seus Aplicativos".</li>
                              <li>Selecione a opção <strong>Web (&lt;/&gt;)</strong>.</li>
                              <li>Copie todo o código dentro de <code>const firebaseConfig = ...</code></li>
                          </ol>
                      </div>
                      
                      <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Cole a Configuração aqui:</label>
                          <textarea 
                              className="w-full h-40 p-3 border rounded-lg font-mono text-xs focus:ring-2 focus:ring-blue-500 bg-gray-50 text-gray-600"
                              placeholder={`{\n  "apiKey": "AIzaSy...",\n  "authDomain": "...",\n  "databaseURL": "...",\n  "projectId": "...",\n  ...\n}`}
                              value={configInput}
                              onChange={(e) => setConfigInput(e.target.value)}
                          />
                          <p className="text-[10px] text-gray-400 mt-1">
                             Não use a chave que começa com "BPg2..." (Web Push). Precisamos do objeto que tem "apiKey".
                          </p>
                      </div>
                      <button 
                          onClick={handleSaveConfig}
                          className="w-full bg-blue-600 text-white py-2 rounded-lg font-bold hover:bg-blue-700 transition-colors"
                      >
                          Salvar e Conectar
                      </button>
                  </div>
              ) : (
                  <div className="space-y-4">
                      <div className="bg-green-50 p-4 rounded-lg text-sm text-green-800 flex items-center gap-2 border border-green-100">
                          <Wifi size={16} /> 
                          <div>
                            <strong>Conexão ativa!</strong>
                            <p className="text-xs">As alterações feitas aqui aparecem instantaneamente nos outros dispositivos conectados.</p>
                          </div>
                      </div>
                      <button 
                          onClick={disconnectCloud}
                          className="w-full border border-red-200 text-red-600 py-2 rounded-lg font-bold hover:bg-red-50 transition-colors"
                      >
                          Desconectar e Usar Offline
                      </button>
                  </div>
              )}
          </div>
          
          <div className="text-center text-xs text-gray-400">
              Versão do App: 5.2.0 (Validação de Config)
          </div>
      </div>
  );

  const renderFuelingView = () => {
    if (!currentSheet) return null;
    return (
    <div className="space-y-6 pb-32">
       {/* Tabs */}
       <div className="bg-white p-2 rounded-xl shadow-sm border border-gray-200">
          <div className="flex space-x-2">
            {(['GASOLINA', 'DIESEL'] as FuelType[]).map((tab) => {
              const isActive = activeTab === tab;
              const color = tab === 'GASOLINA' ? 'blue' : 'red';
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-bold rounded-lg transition-all ${
                    isActive 
                    ? `bg-${color}-50 text-${color}-700 ring-2 ring-${color}-500 shadow-sm` 
                    : 'text-gray-500 hover:bg-gray-100'
                  }`}
                >
                  <div className={`w-3 h-3 rounded-full ${isActive ? `bg-${color}-500` : 'bg-gray-300'}`} />
                  {tab}
                </button>
              );
            })}
          </div>
       </div>

       {/* Form */}
       <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="bg-gray-50 px-6 py-3 border-b border-gray-200">
            <h2 className={`font-bold text-${activeTab==='GASOLINA'?'blue':'red'}-600 flex items-center gap-2 text-sm uppercase tracking-wide`}>
              <Plus size={16} /> 
              Novo Abastecimento: {activeTab}
            </h2>
          </div>
          
          <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-4">
             {/* Date/Time */}
             <div className="md:col-span-2">
              <Input label="Data" type="date" value={currentDraft.data} onChange={(e) => handleEntryChange('data', e.target.value)} />
            </div>
            <div className="md:col-span-2">
              <Input label="Hora" type="time" value={currentDraft.hora} onChange={(e) => handleEntryChange('hora', e.target.value)} />
            </div>

            <div className="col-span-full border-t border-gray-100 my-1"></div>

            <div className="md:col-span-5">
              <Input label="Viatura / Descrição" placeholder="Ex: Ranger 001" value={currentDraft.viatura?.descricao} onChange={(e) => handleEntryChange('viatura', e.target.value, 'descricao')} />
            </div>
            <div className="md:col-span-3">
              <Input label="Reg. Fab / Placa" value={currentDraft.viatura?.regFab} onChange={(e) => handleEntryChange('viatura', e.target.value, 'regFab')} />
            </div>
            <div className="md:col-span-2">
              <Input label="Hodômetro" type="number" value={currentDraft.viatura?.hodometro} onChange={(e) => handleEntryChange('viatura', e.target.value, 'hodometro')} />
            </div>
            <div className="md:col-span-2">
              <Input label="Qtd. Litros" type="number" step="0.1" 
                className={`font-bold text-lg text-${activeTab==='GASOLINA'?'blue':'red'}-600`}
                value={currentDraft.qtdLitros} onChange={(e) => handleEntryChange('qtdLitros', e.target.value)} />
            </div>

            <div className="col-span-full border-t border-gray-100 my-1"></div>

            <div className="md:col-span-5">
              <Input label="Motorista (Posto/Nome)" value={currentDraft.motorista?.postoNome} onChange={(e) => handleEntryChange('motorista', e.target.value, 'postoNome')} />
            </div>
            <div className="md:col-span-3">
              <Input label="Unidade/OM" value={currentDraft.viatura?.unidade} onChange={(e) => handleEntryChange('viatura', e.target.value, 'unidade')} />
            </div>
            <div className="md:col-span-4 flex items-end">
               <button 
                onClick={openDriverSignature}
                className={`w-full h-[42px] border rounded-md flex items-center justify-center gap-2 transition-colors ${
                    currentDraft.motorista?.signature 
                    ? 'border-green-500 bg-green-50 text-green-700' 
                    : 'border-dashed border-gray-400 text-gray-500 hover:border-blue-500 hover:text-blue-500'
                }`}
              >
                {currentDraft.motorista?.signature ? <span className="font-medium flex items-center gap-1"><PenTool size={16}/> Assinado</span> : <span className="flex items-center gap-1"><PenTool size={16}/> Assinar</span>}
              </button>
            </div>

             <div className="md:col-span-3">
               <Input label="OS" value={currentDraft.ordemServico} onChange={(e) => handleEntryChange('ordemServico', e.target.value)} />
            </div>
            <div className="md:col-span-2">
              <Input label="Bico" value={currentDraft.bico} onChange={(e) => handleEntryChange('bico', e.target.value)} />
            </div>
            <div className="md:col-span-4">
               <Input label="Abastecedor" value={currentDraft.abastecedor} onChange={(e) => handleEntryChange('abastecedor', e.target.value)} />
            </div>
             <div className="md:col-span-3 pt-6">
              <button 
                onClick={addEntry}
                className={`w-full text-white py-2 rounded-lg font-bold transition-colors shadow-sm flex justify-center items-center gap-2 ${activeTab === 'GASOLINA' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-red-600 hover:bg-red-700'}`}
              >
                <Plus size={20} /> INSERIR
              </button>
            </div>
          </div>
       </div>

       {/* List */}
       <div className="space-y-3">
         {currentSheet.entries.map((entry) => (
           <div key={entry.id} className="bg-white p-3 rounded-lg shadow-sm border border-gray-200 relative">
             <button onClick={() => removeEntry(entry.id)} className="absolute top-2 right-2 text-gray-300 hover:text-red-500"><Trash2 size={16} /></button>
             <div className="flex gap-3">
               <div className={`bg-${activeTab==='GASOLINA'?'blue':'red'}-100 text-${activeTab==='GASOLINA'?'blue':'red'}-800 px-3 py-2 rounded-md text-center min-w-[60px] flex flex-col justify-center`}>
                  <span className="text-xl font-bold">{entry.qtdLitros}</span>
                  <span className="text-[10px] uppercase">Litros</span>
               </div>
               <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm flex-grow pr-8">
                  <div>
                    <span className="text-xs text-gray-400 block">Viatura</span>
                    <span className="font-semibold text-gray-800">{entry.viatura.descricao}</span>
                  </div>
                  <div>
                    <span className="text-xs text-gray-400 block">Motorista</span>
                    <span>{entry.motorista.postoNome}</span>
                  </div>
                  <div className="hidden md:block">
                    <span className="text-xs text-gray-400 block">Data/Hora</span>
                    <span>{entry.data.split('-').reverse().slice(0,2).join('/')} - {entry.hora}</span>
                  </div>
                  <div>
                     <span className="text-xs text-gray-400 block">Assinatura</span>
                     {entry.motorista.signature ? <span className="text-green-600 text-xs">OK</span> : <span className="text-red-400 text-xs">Pendente</span>}
                  </div>
               </div>
             </div>
           </div>
         ))}
       </div>

       {/* Footer */}
       <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2 text-sm uppercase">
                Fechamento da Folha ({activeTab})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <Input label="Responsável" value={currentSheet.metadata.responsibleName} onChange={(e) => updateMetadata('responsibleName', e.target.value)} />
                <Input label="SARAM" value={currentSheet.metadata.responsibleSaram} onChange={(e) => updateMetadata('responsibleSaram', e.target.value)} />
                <button 
                    onClick={openResponsibleSignature}
                    className={`h-[42px] w-full border rounded-md flex items-center justify-center gap-2 transition-colors text-sm ${
                        currentSheet.metadata.responsibleSignature
                        ? 'border-green-500 bg-green-50 text-green-700' 
                        : 'border-dashed border-gray-400 text-gray-500 hover:border-blue-500 hover:text-blue-500'
                    }`}
                >
                    {currentSheet.metadata.responsibleSignature ? 'Assinado' : 'Assinar Folha'}
                </button>
            </div>
        </div>

        {/* Action Bar */}
        <div className="grid grid-cols-2 gap-4">
             <button
               type="button"
               onClick={archiveAndClearSheet}
               disabled={currentSheet.entries.length === 0}
               className="bg-gray-800 text-white py-4 rounded-lg flex items-center justify-center gap-2 hover:bg-gray-900 disabled:opacity-50 text-sm md:text-base font-bold shadow-lg"
             >
               <Share2 size={18} /> Arquivar e Enviar
             </button>
             <button
               type="button"
               onClick={() => handleGeneratePDF()}
               disabled={currentSheet.entries.length === 0}
               className={`text-white py-4 rounded-lg flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 text-sm md:text-base font-bold ${activeTab === 'GASOLINA' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-red-600 hover:bg-red-700'}`}
             >
               <Printer size={18} /> Apenas PDF
             </button>
        </div>
    </div>
  )};

  const renderDashboardView = () => {
    if (!currentDashboard) return null;
    return (
    <div className="space-y-6 pb-32">
       {/* Daily Notice */}
       <div className="bg-white rounded-xl shadow-sm border border-orange-200 overflow-hidden">
          <div className="bg-orange-50 px-4 py-3 border-b border-orange-100 flex justify-between items-center">
             <h2 className="font-bold text-orange-800 flex items-center gap-2 text-sm uppercase">
               <Bell size={18} /> Aviso do Dia ({selectedOrg})
             </h2>
             <label className="flex items-center gap-2 text-xs font-bold text-orange-700 cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={currentDashboard.isUrgent} 
                  onChange={(e) => updateDashboard('isUrgent', e.target.checked)}
                  className="rounded text-orange-600 focus:ring-orange-500" 
                />
                ALERTA
             </label>
          </div>
          <div className="p-4">
            <textarea 
               className="w-full border-gray-200 rounded-lg text-sm p-3 focus:ring-orange-500 focus:border-orange-500 min-h-[80px]"
               placeholder={`Avisos para ${selectedOrg}...`}
               value={currentDashboard.dailyMessage}
               onChange={(e) => updateDashboard('dailyMessage', e.target.value)}
            />
          </div>
       </div>

       {/* Add Auth */}
       <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="bg-gray-50 px-4 py-3 border-b border-gray-200">
             <h2 className="font-bold text-gray-700 flex items-center gap-2 text-sm uppercase">
               <FileUp size={18} /> Nova Autorização
             </h2>
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
             <Input label="Militar/Nome" value={newAuth.militarNome} onChange={(e) => setNewAuth({...newAuth, militarNome: e.target.value})} />
             <Input label="Nº Documento" value={newAuth.numeroDoc} onChange={(e) => setNewAuth({...newAuth, numeroDoc: e.target.value})} />
             <Input label="Unidade/OM" value={newAuth.unidade} onChange={(e) => setNewAuth({...newAuth, unidade: e.target.value})} />
             <Input label="Data Autorização" type="date" value={newAuth.dataAutorizacao} onChange={(e) => setNewAuth({...newAuth, dataAutorizacao: e.target.value})} />
             <div className="md:col-span-2">
                <label className="text-xs font-medium text-gray-500 uppercase tracking-wider block mb-1">Anexar PDF (Autorização)</label>
                <div className="flex gap-2">
                   <label className="flex-grow flex items-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-md cursor-pointer hover:bg-gray-50 text-sm text-gray-600">
                      <FileUp size={16} />
                      {newAuth.pdfName || 'Selecionar Arquivo PDF...'}
                      <input type="file" accept="application/pdf" className="hidden" onChange={handleFileUpload} />
                   </label>
                </div>
             </div>
             <div className="md:col-span-2">
               <button onClick={addAuthorization} className="w-full bg-blue-600 text-white py-2 rounded-lg font-bold hover:bg-blue-700">Adicionar Autorização</button>
             </div>
          </div>
       </div>

       {/* List Auths */}
       <div className="space-y-3">
         <h3 className="font-bold text-gray-600 text-sm uppercase px-1">Autorizações Ativas</h3>
         {currentDashboard.authorizations.length === 0 && <p className="text-center text-gray-400 text-sm py-4">Nenhuma autorização cadastrada.</p>}
         {currentDashboard.authorizations.map(auth => (
           <div key={auth.id} className="bg-white p-3 rounded-lg shadow-sm border border-gray-200 flex justify-between items-start">
              <div>
                 <div className="font-bold text-gray-800">{auth.militarNome} <span className="text-gray-400 font-normal">| {auth.numeroDoc}</span></div>
                 <div className="text-xs text-gray-500 uppercase">{auth.unidade} • {auth.dataAutorizacao.split('-').reverse().join('/')}</div>
                 {auth.pdfName && <div className="text-xs text-blue-600 flex items-center gap-1 mt-1"><FileText size={12}/> {auth.pdfName}</div>}
              </div>
              <button onClick={() => removeAuthorization(auth.id)} className="text-gray-400 hover:text-red-500"><Trash2 size={16} /></button>
           </div>
         ))}
       </div>
    </div>
  )};

  const renderHistoryView = () => (
    <div className="space-y-4 pb-32">
       <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200">
         <div className="relative">
            <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
            <input placeholder="Buscar no histórico..." className="w-full pl-10 pr-4 py-2 border rounded-lg bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500" />
         </div>
       </div>

       {appData.history.length === 0 ? (
         <div className="text-center py-20 text-gray-400">
            <History size={48} className="mx-auto mb-2 opacity-20" />
            <p>Histórico vazio.</p>
         </div>
       ) : (
         appData.history.map(item => (
           <div key={item.id} className="bg-white p-4 rounded-xl shadow-sm border border-gray-200">
              <div className="flex justify-between items-start mb-2">
                 <div>
                    <div className="flex gap-2 mb-1">
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase text-white ${item.organization === 'AFA' ? 'bg-blue-800' : 'bg-orange-800'}`}>
                            {item.organization}
                        </span>
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase text-white ${item.sheetType === 'GASOLINA' ? 'bg-blue-500' : 'bg-red-500'}`}>
                            {item.sheetType}
                        </span>
                    </div>
                    <h4 className="font-bold text-gray-800 text-sm">Fechamento: {new Date(item.dateClosed).toLocaleDateString()}</h4>
                 </div>
                 <div className="text-right">
                    <div className="text-lg font-black text-gray-900">{item.totalLiters} L</div>
                    <div className="text-xs text-gray-500">{item.entryCount} abastecimentos</div>
                 </div>
              </div>
              <div className="flex gap-2 mt-4 pt-3 border-t border-gray-100">
                 <button 
                  onClick={() => handleGeneratePDF(item.data, item.sheetType, item.organization)}
                  className="flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold text-blue-600 bg-blue-50 rounded hover:bg-blue-100"
                 >
                   <Printer size={14} /> Re-imprimir PDF
                 </button>
              </div>
           </div>
         ))
       )}
    </div>
  );

  // --- Main Logic ---

  if (!selectedOrg) {
      return renderLandingPage();
  }

  return (
    <div className="min-h-screen bg-gray-100 font-sans text-gray-800">
      {/* Top Header */}
      <header className="bg-white shadow-sm sticky top-0 z-30 border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 py-3 flex justify-between items-center">
             <div className="flex items-center gap-2">
                <div className="flex flex-col">
                    <span className="text-[10px] font-bold uppercase text-gray-400">Organização</span>
                    <h1 className="font-bold text-gray-800 leading-tight text-sm md:text-base flex items-center gap-2">
                        {selectedOrg === 'AFA' && <Plane size={16} className="text-blue-600" />}
                        {selectedOrg === 'FAYS' && <Tractor size={16} className="text-orange-600" />}
                        {selectedOrg === 'AFA' ? 'Academia da Força Aérea' : 'Fazenda da Aeronáutica'}
                    </h1>
                </div>
             </div>
             <div className="flex items-center gap-2">
                 {/* Connection Status Indicator */}
                 <button 
                    onClick={() => setView('SETTINGS')}
                    className={`p-2 rounded-full transition-colors ${syncStatus === 'connected' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-400'}`}
                 >
                     {syncStatus === 'connected' ? <Wifi size={16} /> : <Settings size={16} />}
                 </button>

                 <button 
                   onClick={() => setSelectedOrg(null)}
                   className="text-xs font-bold text-gray-500 hover:text-gray-800 flex items-center gap-1 bg-gray-100 px-3 py-1.5 rounded-full"
                 >
                    <LogOut size={14} /> Sair
                 </button>
             </div>
        </div>
        {/* Daily Notice Ticker Mobile */}
        {currentDashboard?.dailyMessage && view !== 'SETTINGS' && (
           <div className={`px-4 py-2 text-xs font-bold flex items-center justify-center text-center ${currentDashboard.isUrgent ? 'bg-red-50 text-red-700' : 'bg-orange-50 text-orange-700'}`}>
              <span className="mr-2"><AlertTriangle size={12} /></span>
              {currentDashboard.dailyMessage}
           </div>
        )}
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6">
         {view === 'FUELING' && renderFuelingView()}
         {view === 'DASHBOARD' && renderDashboardView()}
         {view === 'HISTORY' && renderHistoryView()}
         {view === 'SETTINGS' && renderSettingsView()}
      </main>

      {/* Bottom Nav */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 pb-safe z-40">
        <div className="flex justify-around items-center h-16 max-w-3xl mx-auto">
           <button 
             onClick={() => setView('FUELING')}
             className={`flex flex-col items-center gap-1 w-full h-full justify-center ${view === 'FUELING' ? 'text-blue-600' : 'text-gray-400'}`}
           >
             <Fuel size={24} />
             <span className="text-[10px] font-bold uppercase">Abastecer</span>
           </button>
           <button 
             onClick={() => setView('DASHBOARD')}
             className={`flex flex-col items-center gap-1 w-full h-full justify-center ${view === 'DASHBOARD' ? 'text-orange-500' : 'text-gray-400'}`}
           >
             <LayoutDashboard size={24} />
             <span className="text-[10px] font-bold uppercase">Avisos/Auth</span>
           </button>
           <button 
             onClick={() => setView('HISTORY')}
             className={`flex flex-col items-center gap-1 w-full h-full justify-center ${view === 'HISTORY' ? 'text-purple-600' : 'text-gray-400'}`}
           >
             <History size={24} />
             <span className="text-[10px] font-bold uppercase">Histórico</span>
           </button>
        </div>
      </div>

      {/* Modals */}
      <SignatureModal 
        isOpen={isDriverSigModalOpen} 
        onClose={() => setIsDriverSigModalOpen(false)}
        onSave={saveDriverSignature}
        title="Rubrica do Motorista"
      />

      <SignatureModal 
        isOpen={isResponsibleSigModalOpen} 
        onClose={() => setIsResponsibleSigModalOpen(false)}
        onSave={saveResponsibleSignature}
        title={`Assinatura do Responsável`}
      />
    </div>
  );
};

export default App;