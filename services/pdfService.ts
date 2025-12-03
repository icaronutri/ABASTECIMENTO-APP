
import jsPDF from 'jspdf';
import autoTable, { RowInput } from 'jspdf-autotable';
import { FuelEntry, FuelType, SheetMetadata, Organization } from '../types';

/**
 * Generates the PDF Document object based on the physical form layout.
 */
export const getFuelSheetDoc = (
  entries: FuelEntry[],
  fuelType: FuelType,
  metadata: SheetMetadata,
  organization: Organization
): jsPDF => {
  // A4 Landscape: 297mm x 210mm
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  
  const totalLitros = entries.reduce((acc, curr) => acc + (Number(curr.qtdLitros) || 0), 0);
  const isEmptySheet = entries.length === 0;

  // --- 1. HEADER SECTION ---
  
  // Organization Title (Top Center)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  const orgTitle = organization === 'AFA' ? 'ACADEMIA DA FORÇA AÉREA' : 'FAZENDA DA AERONÁUTICA DE PIRASSUNUNGA';
  doc.text(orgTitle, 148.5, 15, { align: 'center' });

  // Subtitle
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('CONTROLE DE ABASTECIMENTO DE VIATURAS', 148.5, 21, { align: 'center' });

  // Fuel Type Box
  doc.setLineWidth(0.4);
  doc.setDrawColor(0);
  doc.rect(14, 25, 269, 10); // Outer box for fuel type
  
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`TIPO DE COMBUSTÍVEL :   ${fuelType}`, 148.5, 31.5, { align: 'center' });

  // --- 2. TABLE CONSTRUCTION ---

  // Prepare data rows matches the specific columns of the image
  const tableBody: RowInput[] = entries.map((entry) => {
    // Format Date: YYYY-MM-DD -> DD/MM
    const dateParts = entry.data.split('-');
    const formattedDate = dateParts.length === 3 ? `${dateParts[2]}/${dateParts[1]}` : entry.data;

    return [
      formattedDate,                  // DATA
      entry.hora,                     // HORA
      entry.viatura.descricao,        // DESCRIÇÃO
      entry.viatura.regFab,           // REG. FAB
      entry.viatura.hodometro,        // HODÔMETRO
      entry.viatura.unidade,          // UNIDADE
      entry.qtdLitros.toFixed(1),     // QTD LITROS
      entry.motorista.postoNome,      // POSTO-NOME
      '',                             // RUBRICA (Placeholder for Image)
      entry.motorista.saram,          // SARAM
      entry.ordemServico,             // OS
      entry.bico,                     // BICO
      entry.abastecedor               // ABASTECEDOR
    ];
  });

  // Fill empty rows to ensure the table fills the page like a printed form (approx 14 rows)
  const minRows = 14;
  const emptyRowsNeeded = Math.max(0, minRows - entries.length);
  for (let i = 0; i < emptyRowsNeeded; i++) {
    tableBody.push(['', '', '', '', '', '', '', '', '', '', '', '', '']);
  }

  // Define Table Structure
  autoTable(doc, {
    startY: 35, // Start right below the fuel box
    theme: 'grid',
    head: [
      [
        { content: 'DATA', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
        { content: 'HORA', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
        { content: 'VIATURA', colSpan: 4, styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' } },
        { content: 'QTD.\nLITROS', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
        { content: 'MOTORISTA', colSpan: 3, styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' } },
        { content: 'Nº DE ORDEM\nDE SERVIÇO', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
        { content: 'BICO', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
        { content: 'ABASTECEDOR', rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
      ],
      [
        { content: 'DESCRIÇÃO', styles: { halign: 'left' } },
        { content: 'REG. FAB', styles: { halign: 'center' } },
        { content: 'HODÔMETRO', styles: { halign: 'center' } },
        { content: 'UNIDADE\nOU SEÇÃO', styles: { halign: 'center' } },
        { content: 'POSTO-NOME', styles: { halign: 'left' } },
        { content: 'RUBRICA', styles: { halign: 'center' } },
        { content: 'SARAM', styles: { halign: 'center' } },
      ]
    ],
    body: tableBody,
    styles: {
      font: 'helvetica',
      fontSize: 8,
      lineColor: [0, 0, 0],
      lineWidth: 0.2, // Thinner lines for inner cells
      textColor: [0, 0, 0],
      minCellHeight: 9, // Adequate height for signatures
      valign: 'middle',
      cellPadding: 1.5,
    },
    headStyles: {
      fillColor: [230, 230, 230], // Light gray header
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      lineWidth: 0.2,
      lineColor: [0, 0, 0],
    },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center' }, // Data
      1: { cellWidth: 12, halign: 'center' }, // Hora
      // Viatura
      2: { cellWidth: 38, halign: 'left' },   // Descricao
      3: { cellWidth: 18, halign: 'center' }, // Reg Fab
      4: { cellWidth: 20, halign: 'center' }, // Hodometro
      5: { cellWidth: 22, halign: 'center' }, // Unidade
      
      6: { cellWidth: 14, halign: 'center', fontStyle: 'bold' }, // Qtd Litros
      // Motorista
      7: { cellWidth: 38, halign: 'left' },   // Posto Nome
      8: { cellWidth: 20 },                   // Rubrica (Signature)
      9: { cellWidth: 14, halign: 'center' }, // Saram
      
      10: { cellWidth: 20, halign: 'center' }, // OS
      11: { cellWidth: 12, halign: 'center' }, // Bico
      12: { cellWidth: 27, halign: 'left' },   // Abastecedor
    },
    didDrawCell: (data) => {
      // Logic to inject the signature image into the "RUBRICA" column (Index 8)
      if (data.section === 'body' && data.column.index === 8) {
        const rowIndex = data.row.index;
        // Check if we have a valid entry for this row
        if (rowIndex < entries.length) {
          const entry = entries[rowIndex];
          if (entry.motorista.signature) {
            try {
              const cell = data.cell;
              const imgData = entry.motorista.signature;
              
              // Calculate fitting dimensions
              const margin = 1;
              const cellWidth = cell.width;
              const cellHeight = cell.height;
              
              // Simple centering logic
              const imgHeight = cellHeight - (margin * 2);
              const imgWidth = imgHeight * 2; // signatures are usually 2:1 ratio

              // Draw
              doc.addImage(imgData, 'PNG', cell.x + (cellWidth - imgWidth) / 2, cell.y + margin, imgWidth, imgHeight);
            } catch (err) {
              console.warn("Error drawing signature for row", rowIndex, err);
            }
          }
        }
      }
    }
  });

  // --- 3. FOOTER SECTION ---
  
  // Get Y position after table
  const finalY = (doc as any).lastAutoTable.finalY;
  
  // Footer Box
  doc.setLineWidth(0.4);
  doc.rect(14, finalY, 269, 15);

  // 3.1 Total Abastecido (Left)
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('TOTAL ABASTECIDO', 40, finalY + 10);
  
  // Line for Total
  doc.line(75, finalY + 10, 100, finalY + 10);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`${totalLitros.toFixed(1)} L`, 80, finalY + 9);

  // 3.2 Responsável (Right Center)
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('RESPONSÁVEL - NOME E ASSINATURA', 150, finalY + 10);
  
  // Line for Responsável
  doc.line(205, finalY + 10, 275, finalY + 10);

  // Inject Responsible Signature if exists
  if (metadata.responsibleSignature) {
    try {
        // Place signature on top of the line
        doc.addImage(metadata.responsibleSignature, 'PNG', 220, finalY + 2, 40, 8);
    } catch (e) {
        // ignore
    }
  } else if (metadata.responsibleName) {
      doc.setFont('helvetica', 'normal');
      doc.text(metadata.responsibleName, 210, finalY + 9);
  }

  // 3.3 SARAM (Far Right - below responsible line logic in original, but here we fit it)
  doc.text('SARAM', 210, finalY + 14);
  doc.line(223, finalY + 14, 250, finalY + 14);
  if (metadata.responsibleSaram) {
      doc.text(metadata.responsibleSaram, 225, finalY + 13.5);
  }

  // --- 4. WATERMARK (If Empty) ---
  if (isEmptySheet) {
    doc.saveGraphicsState();
    doc.setTextColor(200, 50, 50); // Red
    doc.setFontSize(40);
    doc.setFont('helvetica', 'bold');
    doc.text('NÃO HOUVE ABASTECIMENTO', 148.5, 100, { align: 'center', angle: 30 });
    doc.restoreGraphicsState();
  }

  return doc;
};

/**
 * Main function called by UI to trigger download
 */
export const generateFuelSheetPDF = (
  entries: FuelEntry[],
  fuelType: FuelType,
  metadata: SheetMetadata,
  organization: Organization,
  // OrgLogo param is deprecated but kept for signature compatibility
  _orgLogoBase64?: string
) => {
    try {
        const doc = getFuelSheetDoc(entries, fuelType, metadata, organization);
        const dateStr = new Date().toISOString().slice(0, 10);
        // Direct save - works best for mobile browsers
        doc.save(`GestorAbast_${organization}_${dateStr}_${fuelType}.pdf`);
    } catch (error) {
        console.error("Error generating PDF:", error);
        alert("Erro ao criar PDF. Verifique se há assinaturas corrompidas.");
    }
};
