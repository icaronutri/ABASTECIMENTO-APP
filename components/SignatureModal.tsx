import React, { useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { X, Check, Eraser } from 'lucide-react';

interface SignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (signatureData: string) => void;
  title?: string;
}

const SignatureModal: React.FC<SignatureModalProps> = ({ isOpen, onClose, onSave, title = 'Assinatura' }) => {
  const sigPad = useRef<SignatureCanvas>(null);
  const [isEmpty, setIsEmpty] = useState(true);

  if (!isOpen) return null;

  const clear = () => {
    sigPad.current?.clear();
    setIsEmpty(true);
  };

  const save = () => {
    if (sigPad.current && !sigPad.current.isEmpty()) {
      onSave(sigPad.current.getTrimmedCanvas().toDataURL('image/png'));
      onClose();
    }
  };

  const handleEnd = () => {
    if (sigPad.current) {
        setIsEmpty(sigPad.current.isEmpty());
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center p-4 border-b">
          <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <X size={24} />
          </button>
        </div>

        <div className="p-4 flex-grow flex justify-center bg-gray-50">
          <div className="border-2 border-dashed border-gray-300 rounded bg-white">
            <SignatureCanvas
              ref={sigPad}
              penColor="black"
              backgroundColor="white"
              onEnd={handleEnd}
              canvasProps={{
                className: 'signature-canvas',
                width: 320,
                height: 200,
              }}
            />
            <div className="text-center text-xs text-gray-400 py-1 select-none pointer-events-none">
              Assine com o dedo ou mouse acima
            </div>
          </div>
        </div>

        <div className="flex justify-between p-4 border-t bg-gray-50 rounded-b-lg">
          <button
            onClick={clear}
            className="flex items-center gap-2 px-4 py-2 text-red-600 hover:bg-red-50 rounded transition-colors"
          >
            <Eraser size={18} />
            Limpar
          </button>
          <button
            onClick={save}
            disabled={isEmpty}
            className={`flex items-center gap-2 px-6 py-2 rounded text-white transition-colors ${
              isEmpty ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            <Check size={18} />
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
};

export default SignatureModal;
