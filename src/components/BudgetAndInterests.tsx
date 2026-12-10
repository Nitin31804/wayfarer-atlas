import { useEffect, useState } from 'react';
import { BedDouble, Clock, Compass, DollarSign, LocateFixed, ShoppingBag, Sparkles, TrainFront, UserCheck, Users, Utensils } from 'lucide-react';
import { CURRENCY_RATES, INTEREST_OPTIONS, TRAVEL_VIBES } from '../data/countries';
import type { CityData, CountryData, CurrencyCode, InterestCategory, TravelVibe, TripMode, VisitorType } from '../types/travel';

interface BudgetAndInterestsProps {
  country: CountryData | null;
  tripMode: TripMode;
  onTripModeChange: (m: TripMode) => void;
  originPlace: string;
  onOriginChange: (v: string) => void;
  onUseLiveLocation: () => void;
  locatingUser: boolean;
  friendsCount: number;
  onFriendsCountChange: (n: number) => void;
  picnicCityId: string;
  onPicnicCityChange: (cityId: string) => void;
  cities: CityData[];
  currency: CurrencyCode;
  onCurrencyChange: (c: CurrencyCode) => void;
  visitorType: VisitorType;
  onVisitorTypeChange: (v: VisitorType) => void;
  totalBudget: number;
  onBudgetChange: (val: number) => void;
  days: number;
  onDaysChange: (d: number) => void;
  interests: InterestCategory[];
  onToggleInterest: (id: InterestCategory) => void;
  vibes: TravelVibe[];
  onToggleVibe: (id: TravelVibe) => void;
  startTime: string;
  onStartTimeChange: (t: string) => void;
  availableHours: number;
  onAvailableHoursChange: (h: number) => void;
  onFindTopPlaces: () => void;
}

const PRESETS = [
  { label: 'Backpacker ($)', usd: 450 },
  { label: 'Moderate ($$)', usd: 1200 },
  { label: 'Comfort ($$$)', usd: 2600 },
  { label: 'Luxury ($$$$)', usd: 5000 },
];

export function BudgetAndInterests({
  country,
  tripMode,
  onTripModeChange,
  originPlace,
  onOriginChange,
  onUseLiveLocation,
  locatingUser,
  friendsCount,
  onFriendsCountChange,
  picnicCityId,
  onPicnicCityChange,
  cities,
  currency,
  onCurrencyChange,
  visitorType,
  onVisitorTypeChange,
  totalBudget,
  onBudgetChange,
  days,
  onDaysChange,
  interests,
  onToggleInterest,
  vibes,
  onToggleVibe,
  startTime,
  onStartTimeChange,
  availableHours,
  onAvailableHoursChange,
  onFindTopPlaces,
}: BudgetAndInterestsProps) {
  const rate = CURRENCY_RATES[currency];
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(totalBudget));
  const [isEditingBudget, setIsEditingBudget] = useState(false);

  useEffect(() => {
    if (!isEditingBudget) {
      setBudgetDraft(String(totalBudget));
    }
  }, [totalBudget, isEditingBudget]);

  const budgetUsd = Math.round(totalBudget / rate.perUsd);
  const localAmount = country ? Math.round(budgetUsd * country.usdToLocalRate) : null;

  const travelPct = tripMode === 'picnic' ? 30 : 22;
  const foodPct = tripMode === 'picnic' ? 45 : 25;
  const hotelPct = tripMode === 'picnic' ? 0 : 35;
  const shoppingPct = tripMode === 'picnic' ? 25 : 18;

  const travelAmt = Math.round((totalBudget * travelPct) / 100);
  const foodAmt = Math.round((totalBudget * foodPct) / 100);
  const hotelAmt = Math.round((totalBudget * hotelPct) / 100);
  const shoppingAmt = Math.max(0, totalBudget - travelAmt - foodAmt - hotelAmt);

  const budgetSections = [
    {
      id: 'travel',
      label: 'Travel',
      sub: tripMode === 'picnic' ? 'Metro · Auto' : 'Transit · Flights',
      pct: travelPct,
      amt: travelAmt,
      color: '#8ab4f8',
      bg: 'rgba(56, 189, 248, 0.12)',
      border: 'rgba(56, 189, 248, 0.32)',
      Icon: TrainFront,
    },
    {
      id: 'food',
      label: 'Food',
      sub: 'Meals · Cafes',
      pct: foodPct,
      amt: foodAmt,
      color: '#fdd663',
      bg: 'rgba(245, 158, 11, 0.12)',
      border: 'rgba(245, 158, 11, 0.32)',
      Icon: Utensils,
    },
    {
      id: 'hotels',
      label: 'Hotels',
      sub: tripMode === 'picnic' ? 'Same-Day Return' : 'Rated Stays',
      pct: hotelPct,
      amt: hotelAmt,
      color: '#c58af9',
      bg: 'rgba(129, 140, 248, 0.12)',
      border: 'rgba(129, 140, 248, 0.32)',
      Icon: BedDouble,
    },
    {
      id: 'shopping',
      label: 'Shopping',
      sub: tripMode === 'picnic' ? 'Markets · Fun' : 'Souvenirs · Malls',
      pct: shoppingPct,
      amt: shoppingAmt,
      color: '#81c995',
      bg: 'rgba(52, 211, 153, 0.12)',
      border: 'rgba(52, 211, 153, 0.32)',
      Icon: ShoppingBag,
    },
  ];

  return (
    <div>
      <div className="setup-grid">
        {/* 3-Option Trip Mode Selector */}
        <div className="section-card" style={{ marginBottom: 0 }}>
          <h2 className="section-title">Trip Type</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {(
              [
                { id: 'picnic', label: '1-Day Outing', sub: 'Local · Friends' },
                { id: 'states', label: 'Explore State', sub: 'Specific State' },
                { id: 'country', label: 'Country Tour', sub: '15–20 Days' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onTripModeChange(opt.id)}
                className={`chip ${tripMode === opt.id ? 'selected' : ''}`}
                style={{
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  padding: '9px 9px',
                  borderRadius: 12,
                  gap: 2,
                }}
              >
                <span style={{ fontSize: '0.73rem', fontWeight: 700 }}>{opt.label}</span>
                <span style={{ fontSize: '0.63rem', opacity: 0.8 }}>{opt.sub}</span>
              </button>
            ))}
          </div>

          {tripMode === 'picnic' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginTop: 10 }}>
              <div>
                <label htmlFor="picnic-origin" style={{ display: 'block', fontSize: '0.68rem', color: '#9aa0a6', fontWeight: 700, marginBottom: 4 }}>
                  STARTING FROM (YOUR LOCATION)
                </label>
                <div style={{ display: 'flex', gap: 5 }}>
                  <input
                    id="picnic-origin"
                    type="text"
                    value={originPlace}
                    onChange={(e) => onOriginChange(e.target.value)}
                    placeholder="e.g. Faridabad"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      padding: '7px 9px',
                      borderRadius: 9,
                      border: '1px solid rgba(148,163,184,0.25)',
                      background: 'var(--input-bg)',
                      color: 'var(--text)',
                      fontSize: '0.8rem',
                    }}
                  />
                  <button
                    type="button"
                    title="Use my live GPS location"
                    aria-label="Use my live GPS location"
                    disabled={locatingUser}
                    onClick={onUseLiveLocation}
                    style={{
                      border: '1px solid rgba(56,189,248,0.4)',
                      background: 'rgba(56,189,248,0.14)',
                      color: '#8ab4f8',
                      borderRadius: 9,
                      padding: '0 9px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <LocateFixed size={13} />
                    {locatingUser ? '...' : 'GPS'}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="picnic-city" style={{ display: 'block', fontSize: '0.68rem', color: '#9aa0a6', fontWeight: 700, marginBottom: 4 }}>
                  PICNIC CITY
                </label>
                <select
                  id="picnic-city"
                  value={picnicCityId}
                  onChange={(e) => onPicnicCityChange(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '7px 8px',
                    borderRadius: 9,
                    border: '1px solid rgba(148,163,184,0.25)',
                    background: 'var(--input-bg)',
                    color: 'var(--text)',
                    fontSize: '0.82rem',
                  }}
                >
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
              {showMoreOptions && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 10 }}>
                  <div>
                    <label htmlFor="picnic-start-time" style={{ display: 'block', fontSize: '0.68rem', color: '#9aa0a6', fontWeight: 700, marginBottom: 4 }}>
                      <Clock size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                      START TIME
                    </label>
                    <input
                      id="picnic-start-time"
                      type="time"
                      value={startTime}
                    onChange={(e) => onStartTimeChange(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      borderRadius: 9,
                      border: '1px solid rgba(148,163,184,0.25)',
                      background: 'var(--input-bg)',
                      color: 'var(--text)',
                      fontSize: '0.82rem',
                    }}
                  />
                </div>
                <div>
                  <label htmlFor="picnic-hours" style={{ display: 'block', fontSize: '0.68rem', color: '#9aa0a6', fontWeight: 700, marginBottom: 4 }}>
                    AVAILABLE TIME (HRS)
                  </label>
                  <input
                    id="picnic-hours"
                    type="number"
                    min={2}
                    max={16}
                    value={availableHours}
                    onChange={(e) => onAvailableHoursChange(Math.max(2, Math.min(16, Number(e.target.value) || 8)))}
                    className="mono"
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      borderRadius: 9,
                      border: '1px solid rgba(148,163,184,0.25)',
                      background: 'var(--input-bg)',
                      color: 'var(--text)',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                    }}
                  />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="section-card" style={{ marginBottom: 0 }}>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <DollarSign size={15} color="#8ab4f8" /> {tripMode === 'picnic' ? 'Budget & Group Size' : 'Tour Budget & Allocation'}
          </h2>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <select
              aria-label="Select currency"
              value={currency}
              onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
              style={{
                padding: '8px 10px',
                borderRadius: 10,
                border: '1px solid rgba(148,163,184,0.25)',
                fontWeight: 600,
                background: 'var(--input-bg)',
                color: 'var(--text)',
              }}
            >
              {Object.keys(CURRENCY_RATES).map((code) => (
                <option key={code} value={code}>
                  {code} ({CURRENCY_RATES[code].symbol})
                </option>
              ))}
            </select>

            <input
              aria-label="Total tour budget"
              type="text"
              inputMode="numeric"
              placeholder="Enter budget"
              value={isEditingBudget ? budgetDraft : String(totalBudget)}
              onFocus={() => {
                setIsEditingBudget(true);
                setBudgetDraft(String(totalBudget));
              }}
              onChange={(e) => {
                const digitsOnly = e.target.value.replace(/[^\d]/g, '');
                setBudgetDraft(digitsOnly);
                if (digitsOnly !== '') {
                  const parsed = Number(digitsOnly);
                  if (Number.isFinite(parsed) && parsed > 0) {
                    onBudgetChange(parsed);
                  }
                }
              }}
              onBlur={() => {
                setIsEditingBudget(false);
                const parsed = Number(budgetDraft);
                if (Number.isFinite(parsed) && parsed >= 10) {
                  onBudgetChange(parsed);
                  setBudgetDraft(String(parsed));
                } else {
                  setBudgetDraft(String(totalBudget));
                }
              }}
              className="mono"
              style={{
                flex: '1 1 110px',
                minWidth: 0,
                padding: '8px 10px',
                borderRadius: 10,
                border: '1px solid rgba(148,163,184,0.25)',
                background: 'var(--input-bg)',
                color: 'var(--text)',
                fontWeight: 600,
                fontSize: '0.95rem',
              }}
            />

            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {tripMode === 'picnic' ? (
                <span
                  className="mono"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '6px 10px',
                    borderRadius: 10,
                    background: 'var(--surface-subtle)',
                    border: '1px solid var(--border-glass)',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: 'var(--text)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Users size={13} color="#8ab4f8" />
                  {friendsCount === 0 ? 'Solo (0 friends)' : friendsCount === 1 ? '1 friend' : `${friendsCount} friends`}
                </span>
              ) : (
                <>
                  <input
                    aria-label="Trip days"
                    type="number"
                    min={1}
                    max={30}
                    value={days}
                    onChange={(e) => onDaysChange(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                    className="mono"
                    style={{
                      width: 54,
                      padding: '8px 6px',
                      borderRadius: 10,
                      border: '1px solid rgba(148,163,184,0.25)',
                      background: 'var(--input-bg)',
                      color: 'var(--text)',
                      fontWeight: 600,
                      textAlign: 'center',
                    }}
                  />
                  <span style={{ fontSize: '0.78rem', color: '#9aa0a6', fontWeight: 600 }}>days</span>
                </>
              )}
            </div>
          </div>

          <input
            aria-label="Budget range slider"
            type="range"
            min={50}
            max={Math.round(10000 * rate.perUsd)}
            step={Math.max(50, Math.round(25 * rate.perUsd))}
            value={totalBudget}
            onChange={(e) => onBudgetChange(Number(e.target.value))}
            style={{ width: '100%', accentColor: '#8ab4f8' }}
          />

          {tripMode === 'picnic' && (
            <div style={{ marginTop: 10, marginBottom: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label htmlFor="friends-slider" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#9aa0a6', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Users size={13} color="#8ab4f8" /> NO. OF FRIENDS (0 – 12)
                </label>
                <span className="mono" style={{ fontSize: '0.74rem', fontWeight: 700, color: '#8ab4f8' }}>
                  {friendsCount === 0 ? '0 (Solo)' : friendsCount}
                </span>
              </div>
              <input
                id="friends-slider"
                aria-label="Number of friends"
                type="range"
                min={0}
                max={12}
                step={1}
                value={friendsCount}
                onChange={(e) => onFriendsCountChange(Number(e.target.value))}
                style={{ width: '100%', accentColor: '#2d6a4f' }}
              />
            </div>
          )}

          <div className="quick-chips">
            {PRESETS.map((p) => {
              const val = Math.round(p.usd * rate.perUsd);
              return (
                <button
                  key={p.label}
                  type="button"
                  className={`chip ${Math.abs(totalBudget - val) < val * 0.12 ? 'selected' : ''}`}
                  onClick={() => onBudgetChange(val)}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="budget-bar" aria-label="Balanced trip budget allocation" style={{ marginTop: 12 }}>
            {budgetSections
              .filter((s) => s.pct > 0)
              .map((s) => (
                <div key={s.id} style={{ width: `${s.pct}%`, background: s.color }} title={`${s.label} (${s.pct}%)`} />
              ))}
          </div>

          {showMoreOptions && (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 10,
                  marginTop: 12,
                }}
              >
            {budgetSections.map((s) => {
              const IconComp = s.Icon;
              return (
                <div
                  key={s.id}
                  style={{
                    padding: '11px 12px',
                    borderRadius: 14,
                    background: 'var(--surface-subtle)',
                    border: '1px solid var(--border-glass)',
                    boxShadow: '0 2px 8px rgba(31, 36, 33, 0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <IconComp size={18} color={s.color} strokeWidth={1.75} />
                  <div style={{ fontSize: '0.73rem', color: '#9aa0a6', fontWeight: 600 }}>
                    {s.label}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                    <span className="mono" style={{ fontSize: '1.02rem', fontWeight: 800, color: 'var(--text)' }}>
                      {rate.symbol}{s.amt.toLocaleString()}
                    </span>
                    <span className="mono" style={{ fontSize: '0.72rem', color: '#9aa0a6', fontWeight: 600 }}>
                      / {s.pct}%
                    </span>
                  </div>
                  <div
                    style={{
                      width: '100%',
                      height: 4,
                      borderRadius: 999,
                      background: 'rgba(148, 163, 184, 0.16)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(s.pct, 6)}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: `linear-gradient(90deg, ${s.color}, #2dd4bf)`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div
            style={{
              marginTop: 10,
              padding: '8px 10px',
              borderRadius: 10,
              background: 'var(--surface-subtle)',
              border: '1px solid rgba(148, 163, 184, 0.15)',
              fontSize: '0.78rem',
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <span>
              Daily target:{' '}
              <strong className="mono">
                {rate.symbol}
                {Math.round(totalBudget / Math.max(days, 1)).toLocaleString()}/day
              </strong>
            </span>
            {country && localAmount !== null && country.localCurrency !== currency && (
              <span className="mono" style={{ color: '#8ab4f8', fontWeight: 700 }}>
                ≈ {localAmount.toLocaleString()} {country.localCurrency}
              </span>
            )}
          </div>

          <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed rgba(148,163,184,0.2)' }}>
            <div style={{ fontSize: '0.73rem', color: '#9aa0a6', fontWeight: 700, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
              <UserCheck size={13} /> VISITOR TYPE (ENTRY TICKET RATES)
            </div>
            <div className="quick-chips" style={{ marginTop: 0 }}>
              <button
                type="button"
                className={`chip ${visitorType === 'foreigner' ? 'selected' : ''}`}
                onClick={() => onVisitorTypeChange('foreigner')}
              >
                International Tourist
              </button>
              <button
                type="button"
                className={`chip ${visitorType === 'native' ? 'selected' : ''}`}
                onClick={() => onVisitorTypeChange('native')}
              >
                Native / Resident
              </button>
            </div>
              {country?.hasDualPricing && (
                <p style={{ fontSize: '0.72rem', color: '#81c995', margin: '6px 0 0', fontWeight: 500 }}>
                  Dual pricing active in {country.name}: showing{' '}
                  <strong>{visitorType === 'native' ? 'Native / Citizen' : 'International Tourist'}</strong> monument & park rates.
                </p>
              )}
            </div>
            </>
          )}

          <button
            type="button"
            className="chip"
            onClick={() => setShowMoreOptions((v) => !v)}
            style={{ marginTop: 12, width: '100%', justifyContent: 'center', fontSize: '0.76rem' }}
          >
            {showMoreOptions ? 'Hide extra options' : 'More options (Allocation, Timing & Visitor Type)'}
          </button>
        </div>

        <div className="section-card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Compass size={15} color="#8ab4f8" /> Interests
            </h2>
            <div className="quick-chips" style={{ marginTop: 0 }}>
              {INTEREST_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`chip ${interests.includes(opt.id) ? 'selected' : ''}`}
                  onClick={() => onToggleInterest(opt.id)}
                >
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>

            {showMoreOptions && (
              <>
                <div style={{ fontSize: '0.68rem', color: '#9aa0a6', fontWeight: 700, marginTop: 12, marginBottom: 5 }}>
                  TRAVEL VIBE
                </div>
                <div className="quick-chips" style={{ marginTop: 0 }}>
                  {TRAVEL_VIBES.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      className={`chip ${vibes.includes(v.id) ? 'selected' : ''}`}
                      onClick={() => onToggleVibe(v.id)}
                    >
                      <span>{v.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <button type="button" className="primary-btn" style={{ marginTop: 14 }} onClick={onFindTopPlaces} disabled={!country}>
            <Sparkles size={16} />
            {!country
              ? 'Search a Country First'
              : tripMode === 'picnic'
                ? `Find 1-Day Picnic Spots`
                : tripMode === 'states'
                  ? `Choose State in ${country.name}`
                  : `Suggest Best Places in ${country.name}`}
          </button>
        </div>
      </div>
    </div>
  );
}
