
import jsPDF from 'jspdf';
import autoTable, { RowInput } from 'jspdf-autotable';
import { FuelEntry, FuelType, SheetMetadata, Organization } from '../types';

// Placeholder for FAYS Logo (You can replace this with the base64 of the real logo later)
// AFA Logo is passed from App.tsx or handled here if we had the asset string. 
// Since we are using an Image URL in App.tsx, we will pass the image element or URL to this service if needed, 
// but for PDF generation usually we need base64. 
// Ideally, in a real app, we convert the URL to Base64. 
// For this demo, we assume the signature images are Base64 and work fine. 
// For the main logo, we will use a text header or try to use the image if available in DOM.

export const getFuelSheetDoc = (
  entries: FuelEntry[],
  fuelType: FuelType,
  metadata: SheetMetadata,
  organization: Organization,
  orgLogoBase64?: string 
): jsPDF => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const totalLitros = entries.reduce((acc, curr) => acc + (Number(curr.qtdLitros) || 0), 0);

  // --- Header / Logo Section ---
  // We can draw a header box
  doc.setLineWidth(0.3);
  // Header Box
  // doc.rect(14, 10, 269, 25); 

  // Logo logic
  if (orgLogoBase64) {
      try {
        doc.addImage(orgLogoBase64, 'PNG', 20, 12, 20, 20); // Adjust positioning
      } catch (e) {
          console.warn("Could not add logo to PDF", e);
      }
  }

  // Organization Title
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  const orgTitle = organization === 'AFA' ? 'ACADEMIA DA FORÇA AÉREA' : 'FAZENDA DA AERONÁUTICA DE PIRASSUNUNGA';
  doc.text(orgTitle, 148.5, 20, { align: 'center' });

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('CONTROLE DE ABASTECIMENTO DE VIATURAS', 148.5, 26, { align: 'center' });

  // --- Fuel Type Title ---
  doc.setLineWidth(0.3);
  doc.rect(14, 32, 269, 8); // Box for fuel type
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`TIPO DE COMBUSTÍVEL : ${fuelType}`, 148.5, 37, { align: 'center' });

  // --- Table Data Preparation ---
  const tableBody: RowInput[] = entries.map((entry) => {
    return [
      entry.data.split('-').reverse().join('/'), // Format date DD/MM/YYYY
      entry.hora,
      entry.viatura.descricao,
      entry.viatura.regFab,
      entry.viatura.hodometro,
      entry.viatura.unidade,
      entry.qtdLitros.toString(),
      entry.motorista.postoNome,
      '', // Placeholder for signature image (col index 8)
      entry.motorista.saram,
      entry.ordemServico,
      entry.bico,
      entry.abastecedor,
    ];
  });

  // Fill empty rows to look like the paper sheet (approx 15 rows total usually)
  const minRows = 14;
  const emptyRowsNeeded = Math.max(0, minRows - entries.length);
  for (let i = 0; i < emptyRowsNeeded; i++) {
    tableBody.push(['', '', '', '', '', '', '', '', '', '', '', '', '']);
  }

  // --- AutoTable Configuration ---
  autoTable(doc, {
    startY: 42,
    head: [
      [
        { content: 'DATA', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
        { content: 'HORA', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
        { content: 'VIATURA', colSpan: 4, styles: { halign: 'center', valign: 'middle' } },
        { content: 'QTD.\nLITROS', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
        { content: 'MOTORISTA', colSpan: 3, styles: { halign: 'center', valign: 'middle' } },
        { content: 'Nº DE ORDEM\nDE SERVIÇO', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
        { content: 'BICO', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
        { content: 'ABASTECEDOR', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
      ],
      [
        'DESCRIÇÃO',
        'REG. FAB',
        'HODÔMETRO',
        'UNIDADE\nOU SEÇÃO',
        'POSTO-NOME',
        'RUBRICA',
        'SARAM',
      ],
    ],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 8,
      lineColor: [0, 0, 0],
      lineWidth: 0.1,
      cellPadding: 1,
      textColor: [0, 0, 0],
      minCellHeight: 8,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [240, 240, 240], // Light gray header like paper
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      lineWidth: 0.1,
      lineColor: [0, 0, 0],
    },
    columnStyles: {
      0: { cellWidth: 18, halign: 'center' }, // Data
      1: { cellWidth: 12, halign: 'center' }, // Hora
      // Viatura
      2: { cellWidth: 35 }, // Descricao
      3: { cellWidth: 20, halign: 'center' }, // Reg Fab
      4: { cellWidth: 20, halign: 'center' }, // Hodometro
      5: { cellWidth: 25 }, // Unidade
      
      6: { cellWidth: 15, halign: 'center' }, // Qtd
      // Motorista
      7: { cellWidth: 35 }, // Posto Nome
      8: { cellWidth: 20, minCellHeight: 10 }, // Rubrica (Signature)
      9: { cellWidth: 15, halign: 'center' }, // Saram
      
      10: { cellWidth: 20, halign: 'center' }, // OS
      11: { cellWidth: 12, halign: 'center' }, // Bico
      12: { cellWidth: 'auto' }, // Abastecedor
    },
    didDrawCell: (data) => {
      // Inject Driver Signatures
      if (data.section === 'body' && data.column.index === 8) {
        // Find the corresponding entry
        const entryIndex = data.row.index;
        if (entryIndex < entries.length) {
          const entry = entries[entryIndex];
          if (entry.motorista.signature) {
             const dim = data.cell.height - 2;
             // Calculate aspect ratio to fit nicely
             doc.addImage(entry.motorista.signature, 'PNG', data.cell.x + 1, data.cell.y + 1, dim * 2, dim);
          }
        }
      }
    },
  });

  // --- Footer Section ---
  const finalY = (doc as any).lastAutoTable.finalY;
  
  // Draw footer box matching the image
  doc.setLineWidth(0.3);
  doc.rect(14, finalY, 269, 15);
  
  // Total
  doc.setFontSize(9);
  doc.text('TOTAL ABASTECIDO', 45, finalY + 10);
  doc.line(80, finalY + 10, 130, finalY + 10);
  doc.setFontSize(11);
  doc.text(`${totalLitros.toFixed(1)} L`, 95, finalY + 9); // Value on line

  // Responsible
  doc.setFontSize(9);
  doc.text('RESPONSÁVEL - NOME E ASSINATURA', 160, finalY + 10);
  doc.line(215, finalY + 10, 275, finalY + 10);
  
  // Responsible Signature Image
  if (metadata.responsibleSignature) {
    doc.addImage(metadata.responsibleSignature, 'PNG', 220, finalY + 1, 40, 8);
  } else if (metadata.responsibleName) {
    doc.text(metadata.responsibleName, 220, finalY + 9);
  }

  // SARAM Footer
  doc.text('SARAM', 205, finalY + 14);
  doc.line(215, finalY + 14, 240, finalY + 14);
  if (metadata.responsibleSaram) {
     doc.text(metadata.responsibleSaram, 218, finalY + 13.5);
  }

  return doc;
};

export const generateFuelSheetPDF = (
  entries: FuelEntry[],
  fuelType: FuelType,
  metadata: SheetMetadata,
  organization: Organization,
  orgLogoBase64?: string
) => {
    const doc = getFuelSheetDoc(entries, fuelType, metadata, organization, orgLogoBase64);
    doc.save(`GestorAbast_${organization}_${new Date().toISOString().slice(0, 10)}_${fuelType}.pdf`);
};
