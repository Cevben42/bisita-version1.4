import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { FeedbackRecord, LguCity, ReportRecord } from '../types/bisita';

const PALETTE = {
  espresso: [76, 67, 53] as [number, number, number],
  burntOrange: [223, 119, 54] as [number, number, number],
  umber: [136, 97, 57] as [number, number, number],
  amber: [255, 181, 62] as [number, number, number],
  sandBg: [250, 248, 245] as [number, number, number],
  border: [216, 207, 196] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

function drawPageFrame(doc: jsPDF, footerText: string) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(...PALETTE.espresso);
    doc.setLineWidth(0.5);
    doc.rect(8, 8, pageWidth - 16, pageHeight - 16);

    doc.setFontSize(8);
    doc.setTextColor(...PALETTE.umber);
    doc.text(footerText, 14, pageHeight - 11);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 14, pageHeight - 11, { align: 'right' });
  }
}

export function downloadFeedbackPdf(params: {
  city: LguCity;
  feedback: FeedbackRecord[];
  filterLabel?: string;
}) {
  const { city, feedback, filterLabel } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const slug = city.toLowerCase().replace(/\s+/g, '_');

  // Header band
  doc.setFillColor(...PALETTE.espresso);
  doc.rect(12, 12, doc.internal.pageSize.getWidth() - 24, 22, 'F');

  doc.setTextColor(...PALETTE.white);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`BisiTa LGU Tourism SDSS — Feedback & Reviews Report`, 18, 21);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(255, 167, 112);
  const subtitle = filterLabel ? `${city} · Filter: ${filterLabel}` : `${city} · All Recorded Reviews`;
  doc.text(`${subtitle} · Generated ${new Date().toLocaleString()}`, 18, 28);

  // Summary strip
  const total = feedback.length;
  const meanRating =
    total > 0 ? (feedback.reduce((sum, f) => sum + Number(f.rating || 0), 0) / total).toFixed(2) : '0.00';
  const pendingCount = feedback.filter((f) => f.action_status === 'pending').length;
  const acknowledgedCount = feedback.filter((f) => f.action_status === 'acknowledged').length;
  const resolvedCount = feedback.filter((f) => f.action_status === 'resolved').length;

  const statsY = 39;
  const boxes = [
    { label: 'TOTAL REVIEWS', value: String(total) },
    { label: 'MEAN RATING', value: `${meanRating} / 5.0` },
    { label: 'PENDING ACTION', value: String(pendingCount) },
    { label: 'ACKNOWLEDGED', value: String(acknowledgedCount) },
    { label: 'RESOLVED', value: String(resolvedCount) },
  ];
  const boxW = (doc.internal.pageSize.getWidth() - 24 - 16) / boxes.length;

  boxes.forEach((b, idx) => {
    const x = 12 + idx * (boxW + 4);
    doc.setFillColor(...PALETTE.sandBg);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.3);
    doc.rect(x, statsY, boxW, 15, 'FD');

    doc.setFontSize(7);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...PALETTE.umber);
    doc.text(b.label, x + 3, statsY + 5);

    doc.setFontSize(11);
    doc.setTextColor(...PALETTE.espresso);
    doc.text(b.value, x + 3, statsY + 11.5);
  });

  // Table rows
  const rows = feedback.map((fb) => {
    const customPairs = Object.entries(fb.custom_answers || {})
      .filter(([, v]) => String(v || '').trim() !== '')
      .map(([k, v]) => `${k}: ${v}`)
      .join(' | ');

    const visitorMeta = [fb.tourist_name, fb.age ? `Age ${fb.age}` : null, fb.nationality]
      .filter(Boolean)
      .join(' · ');

    const commentBlock = [fb.comment || 'No written comment.', customPairs ? `[Survey] ${customPairs}` : null]
      .filter(Boolean)
      .join('\n');

    return [
      fb.spot_name || fb.tourist_spot_id,
      visitorMeta,
      `${fb.rating}/5`,
      commentBlock,
      `${fb.detected_location || 'N/A'}\n${new Date(fb.submitted_at).toLocaleDateString()}`,
      fb.action_status.toUpperCase(),
      fb.suggested_action || 'Monitor site status',
    ];
  });

  autoTable(doc, {
    startY: 59,
    margin: { left: 12, right: 12, bottom: 18 },
    head: [['Tourist Spot', 'Visitor Profile', 'Rating', 'Feedback & Survey Answers', 'Location & Date', 'Status', 'Possible LGU Action']],
    body: rows.length > 0 ? rows : [['No feedback records found for the current filter.', '', '', '', '', '', '']],
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: PALETTE.espresso,
      lineColor: PALETTE.border,
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: PALETTE.burntOrange,
      textColor: PALETTE.white,
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: PALETTE.sandBg,
    },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold' },
      1: { cellWidth: 34 },
      2: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 82 },
      4: { cellWidth: 36 },
      5: { cellWidth: 23, halign: 'center', fontStyle: 'bold' },
      6: { cellWidth: 48 },
    },
  });

  drawPageFrame(doc, `Official ${city} LGU Tourism Feedback Log · BisiTa Spatial Decision Support System`);
  doc.save(`${slug}_feedback_reviews.pdf`);
}

export function downloadReportPdf(report: ReportRecord) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const slug = report.city_filter.toLowerCase().replace(/\s+/g, '_');

  // Header band
  doc.setFillColor(...PALETTE.espresso);
  doc.rect(12, 12, doc.internal.pageSize.getWidth() - 24, 24, 'F');

  doc.setTextColor(...PALETTE.white);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(report.title, 17, 21);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(255, 167, 112);
  doc.text(
    `Locality: ${report.city_filter} · Type: ${report.report_type.replace('_', ' ')} · Visualization: ${report.visualization_type.toUpperCase()} · ${new Date(report.generated_at).toLocaleString()}`,
    17,
    29
  );

  // KPI cards
  const sum = report.report_data.summary;
  const kpis = [
    { label: 'TOTAL VISITS', value: sum.total_visits.toLocaleString() },
    { label: 'ACTIVE SPOTS', value: String(sum.active_spots) },
    { label: 'MEAN RATING', value: `${sum.avg_rating.toFixed(2)} / 5` },
    { label: 'SURVEY COMPLETION', value: `${sum.survey_completion_rate}%` },
  ];
  const kpiW = (doc.internal.pageSize.getWidth() - 24 - 9) / 4;
  kpis.forEach((k, idx) => {
    const x = 12 + idx * (kpiW + 3);
    doc.setFillColor(...PALETTE.sandBg);
    doc.setDrawColor(...PALETTE.border);
    doc.rect(x, 41, kpiW, 14, 'FD');
    doc.setFontSize(7);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...PALETTE.umber);
    doc.text(k.label, x + 3, 46);
    doc.setFontSize(10.5);
    doc.setTextColor(...PALETTE.espresso);
    doc.text(k.value, x + 3, 52.5);
  });

  // Highlights line
  doc.setFontSize(8.5);
  doc.setTextColor(...PALETTE.espresso);
  doc.setFont('helvetica', 'bold');
  doc.text(`Most Visited Spot: `, 12, 62);
  doc.setFont('helvetica', 'normal');
  doc.text(sum.most_visited_spot || 'N/A', 43, 62);

  doc.setFont('helvetica', 'bold');
  doc.text(`Lowest Rated Spot: `, 110, 62);
  doc.setFont('helvetica', 'normal');
  doc.text(sum.lowest_rated_spot || 'N/A', 142, 62);

  // Spot table
  autoTable(doc, {
    startY: 67,
    margin: { left: 12, right: 12, bottom: 18 },
    head: [['Tourist Spot', 'Category', 'Visits', 'Rating', 'Reviews', 'Searches', 'Load %']],
    body: report.report_data.spots.map((sp) => [
      sp.name,
      sp.category,
      sp.visits.toLocaleString(),
      sp.avg_rating > 0 ? sp.avg_rating.toFixed(2) : '—',
      String(sp.feedback_count),
      String(sp.search_count),
      `${sp.utilization_pct}%`,
    ]),
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.3,
      textColor: PALETTE.espresso,
      lineColor: PALETTE.border,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: PALETTE.burntOrange,
      textColor: PALETTE.white,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: PALETTE.sandBg,
    },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
  });

  // Category Breakdown summary on next area
  const afterTableY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;
  if (report.report_data.category_breakdown.length > 0 && afterTableY < 245) {
    autoTable(doc, {
      startY: afterTableY + 6,
      margin: { left: 12, right: 12, bottom: 18 },
      head: [['Category Classification', 'Spot Count', 'Cumulative Visits']],
      body: report.report_data.category_breakdown.map((c) => [
        c.category,
        String(c.spots),
        c.visits.toLocaleString(),
      ]),
      theme: 'grid',
      styles: {
        fontSize: 8,
        cellPadding: 2.2,
        textColor: PALETTE.espresso,
        lineColor: PALETTE.border,
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: PALETTE.espresso,
        textColor: PALETTE.white,
        fontStyle: 'bold',
      },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right', fontStyle: 'bold' },
      },
    });
  }

  drawPageFrame(doc, `Official Locality SDSS Report · ${report.city_filter} · ${report.date_range.toUpperCase()}`);
  doc.save(`${slug}_${report.report_type}.pdf`);
}
