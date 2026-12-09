import { CURRENCY_RATES } from '../data/countries';
import type { CityData, CountryData, CurrencyCode, Hotel, OptimizedRoute, VisitorType } from '../types/travel';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportPrintableTripPass(
  country: CountryData,
  city: CityData,
  route: OptimizedRoute,
  hotel: Hotel | null,
  currency: CurrencyCode,
  visitorType: VisitorType,
  cityDays: number
) {
  const rate = CURRENCY_RATES[currency];
  const fmt = (usd: number) =>
    usd === 0 ? 'Free' : `${rate.symbol}${(usd * rate.perUsd).toFixed(usd < 10 ? 2 : 0)}`;

  const stopsPerDay = Math.max(1, Math.ceil(route.stops.filter((s) => s.kind === 'place').length / Math.max(1, cityDays)));
  let placeCounter = 0;

  const rowsHtml = route.stops
    .map((stop, idx) => {
      const leg = route.legs[idx];
      let dayHeader = '';
      if (stop.kind === 'place') {
        if (placeCounter % stopsPerDay === 0) {
          const dayNum = Math.floor(placeCounter / stopsPerDay) + 1;
          dayHeader = `<tr class="day-row"><td colspan="4">Day ${dayNum}</td></tr>`;
        }
        placeCounter++;
      }

      const legHtml = leg
        ? `<tr class="leg-row"><td colspan="4">↳ <strong>${escapeHtml(leg.mode.toUpperCase())}</strong>: ${escapeHtml(leg.lineName)} (${leg.durationMinutes} min · ${escapeHtml(fmt(leg.costUsd))})</td></tr>`
        : '';

      return `${dayHeader}<tr>
        <td>${stop.kind === 'origin' ? '📍 Start' : stop.kind === 'metro' ? '🚇 Metro' : stop.kind === 'hub' ? (stop.name.includes('Return Home') ? '🏠 Return' : '🚉 Hub') : stop.kind === 'restaurant' ? '🍽 Meal' : `#${placeCounter}`}</td>
        <td><strong>${escapeHtml(stop.name)}</strong></td>
        <td>${stop.kind === 'origin' ? 'Start' : stop.kind === 'metro' ? 'Board Metro' : stop.kind === 'hub' ? (stop.name.includes('Return Home') ? 'Return Home' : 'Departure') : `${stop.durationMinutes} min`}</td>
        <td>${escapeHtml(fmt(stop.costUsd))}</td>
      </tr>${legHtml}`;
    })
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Wayfarer Pass — ${escapeHtml(city.name)}, ${escapeHtml(country.name)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 32px; max-width: 820px; margin: 0 auto; }
    h1 { margin: 0 0 4px; }
    .meta { color: #475569; font-size: 14px; margin-bottom: 20px; }
    .box { border: 1px solid #cbd5e1; border-radius: 12px; padding: 14px; margin-bottom: 18px; background: #f8fafc; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; }
    .day-row td { background: #e0f2fe; font-weight: 700; color: #0369a1; }
    .leg-row td { background: #f8fafc; color: #475569; font-size: 12px; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <button onclick="window.print()" style="float:right;padding:8px 14px;border-radius:8px;border:1px solid #0284c7;background:#0284c7;color:white;font-weight:700;cursor:pointer">Print / Save PDF</button>
  <h1>${escapeHtml(country.flag)} Wayfarer Pass — ${escapeHtml(city.name)}, ${escapeHtml(country.name)}</h1>
  <div class="meta">${cityDays}-Day Itinerary · Ticket Rates: ${visitorType === 'native' ? 'Native / Citizen' : 'International Tourist'} · Total Est: ${escapeHtml(fmt(route.totalTransitCostUsd + route.totalEntryAndMealCostUsd))}</div>
  ${hotel ? `<div class="box"><strong>🏨 Selected Stay:</strong> ${escapeHtml(hotel.name)} (${hotel.rating} ★) · ${escapeHtml(hotel.area)} · ${escapeHtml(fmt(hotel.pricePerNightUsd))}/night</div>` : ''}
  <table>
    <thead><tr><th>Stop</th><th>Location</th><th>Duration</th><th>Est. Cost</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=750');
  if (win) {
    win.document.write(html);
    win.document.close();
  } else {
    // Fallback download if browser blocks popup
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wayfarer-pass-${city.name.toLowerCase().replace(/\s+/g, '-')}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
}
