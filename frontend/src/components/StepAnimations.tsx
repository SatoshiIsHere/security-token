"use client";

type AnimationPhase = "idle" | "running" | "complete";

interface AnimationProps {
  phase: AnimationPhase;
  type: "standard" | "sto";
}

// Colors
const STO_COLOR = "#9945FF";
const STANDARD_COLOR = "#F59E0B";
const SUCCESS_COLOR = "#10B981";
const ERROR_COLOR = "#EF4444";

// Modern backgrounds
const STO_BG = "linear-gradient(135deg, #f8f4ff 0%, #ede9fe 100%)";
const STANDARD_BG = "linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)";

// Animated arrow with dots
const AnimatedArrow = ({ color, show, dashed = false }: { color: string; show: boolean; dashed?: boolean }) => {
  if (!show) return null;
  return (
    <div className="flex items-center mx-2">
      <svg className="w-16 h-6" viewBox="0 0 64 24">
        <defs>
          <marker id={`arrow-${color.replace('#', '')}`} markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
            <polygon points="0,0 8,4 0,8" fill={color} />
          </marker>
        </defs>
        <line
          x1="0" y1="12" x2="52" y2="12"
          stroke={color}
          strokeWidth="2.5"
          strokeDasharray={dashed ? "6,4" : "none"}
          markerEnd={`url(#arrow-${color.replace('#', '')})`}
        />
      </svg>
    </div>
  );
};

// Person avatar with status
const PersonAvatar = ({
  label,
  status,
  color,
  dimmed = false,
  show = true,
  badge
}: {
  label: string;
  status?: "verified" | "warning" | "error" | "neutral";
  color: string;
  dimmed?: boolean;
  show?: boolean;
  badge?: string;
}) => {
  if (!show) return null;

  const statusColors = {
    verified: { bg: "bg-green-100", border: "border-green-400", icon: "text-green-500" },
    warning: { bg: "bg-amber-100", border: "border-amber-400", icon: "text-amber-500" },
    error: { bg: "bg-red-100", border: "border-red-400", icon: "text-red-500" },
    neutral: { bg: "bg-slate-100", border: "border-slate-300", icon: "text-slate-400" }
  };

  const st = status ? statusColors[status] : null;

  return (
    <div className={`flex flex-col items-center gap-1.5 transition-all duration-300 ${dimmed ? "opacity-40" : "opacity-100"}`}>
      <div className="relative">
        <div
          className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg border-3 ${st ? st.bg + " " + st.border : ""}`}
          style={!st ? { backgroundColor: `${color}15`, borderColor: color, borderWidth: '3px' } : {}}
        >
          <svg className="w-7 h-7" style={{ color: st ? undefined : color }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>
        {status === "verified" && (
          <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 bg-green-500 rounded-full flex items-center justify-center shadow">
            <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
            </svg>
          </div>
        )}
        {status === "error" && (
          <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center shadow">
            <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
        )}
        {status === "warning" && (
          <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 bg-amber-500 rounded-full flex items-center justify-center shadow">
            <span className="text-white text-xs font-bold">!</span>
          </div>
        )}
      </div>
      <span className="text-xs font-semibold text-slate-700">{label}</span>
      {badge && <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 text-purple-600 font-medium">{badge}</span>}
    </div>
  );
};

// Icon circle for concepts
const IconCircle = ({
  icon,
  label,
  color,
  size = "md",
  dimmed = false,
  show = true,
  pulse = false
}: {
  icon: React.ReactNode;
  label: string;
  color: string;
  size?: "sm" | "md" | "lg";
  dimmed?: boolean;
  show?: boolean;
  pulse?: boolean;
}) => {
  if (!show) return null;

  const sizes = {
    sm: "w-10 h-10",
    md: "w-12 h-12",
    lg: "w-14 h-14"
  };

  return (
    <div className={`flex flex-col items-center gap-1.5 transition-all duration-300 ${dimmed ? "opacity-40" : "opacity-100"}`}>
      <div
        className={`${sizes[size]} rounded-xl flex items-center justify-center shadow-lg ${pulse ? "animate-pulse" : ""}`}
        style={{ backgroundColor: `${color}20`, border: `2px solid ${color}` }}
      >
        {icon}
      </div>
      <span className="text-xs font-semibold text-slate-700">{label}</span>
    </div>
  );
};

// Result badge
const ResultBadge = ({ text, success }: { text: string; success: boolean }) => (
  <div className={`absolute bottom-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full text-xs font-bold shadow-md ${
    success ? "bg-green-500 text-white" : "bg-red-500 text-white"
  }`}>
    {text}
  </div>
);

// ============ STEP 1: Token Creation ============
export function CreationAnimation({ phase, type }: AnimationProps) {
  const isSTO = type === "sto";
  const color = isSTO ? STO_COLOR : STANDARD_COLOR;
  const isIdle = phase === "idle";
  const isComplete = phase === "complete";
  const showMiddle = phase === "running" || isComplete;

  return (
    <div className="relative w-full h-40 rounded-2xl overflow-hidden shadow-inner" style={{ background: isSTO ? STO_BG : STANDARD_BG }}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex items-center">
          <IconCircle
            icon={<svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>}
            label="Create"
            color={color}
            dimmed={isIdle}
          />

          <AnimatedArrow color={color} show={showMiddle} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
            ) : (
              <svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
            )}
            label={isSTO ? "Compliance" : "Basic"}
            color={color}
            show={showMiddle}
          />

          <AnimatedArrow color={SUCCESS_COLOR} show={isComplete} />

          <IconCircle
            icon={<svg className="w-6 h-6 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
            label="Done"
            color={SUCCESS_COLOR}
            show={isComplete}
          />
        </div>
      </div>
      {isComplete && <ResultBadge text={isSTO ? "Compliant Token Created" : "Basic Token Created"} success={true} />}
    </div>
  );
}

// ============ STEP 2: KYC Registration ============
export function KYCAnimation({ phase, type }: AnimationProps) {
  const isSTO = type === "sto";
  const color = isSTO ? STO_COLOR : STANDARD_COLOR;
  const isIdle = phase === "idle";
  const isComplete = phase === "complete";
  const showMiddle = phase === "running" || isComplete;

  return (
    <div className="relative w-full h-40 rounded-2xl overflow-hidden shadow-inner" style={{ background: isSTO ? STO_BG : STANDARD_BG }}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex items-center">
          <PersonAvatar
            label="Investor"
            color={color}
            dimmed={isIdle}
            status={isComplete ? (isSTO ? "verified" : "warning") : undefined}
          />

          <AnimatedArrow color={color} show={showMiddle} dashed={!isSTO} />

          {isSTO ? (
            <IconCircle
              icon={<svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>}
              label="KYC Check"
              color={color}
              show={showMiddle}
            />
          ) : (
            <IconCircle
              icon={<svg className="w-6 h-6 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
              label="No Check"
              color={STANDARD_COLOR}
              show={showMiddle}
            />
          )}

          <AnimatedArrow color={isSTO ? SUCCESS_COLOR : ERROR_COLOR} show={isComplete} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" /></svg>
            ) : (
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
            )}
            label={isSTO ? "Verified" : "Risk!"}
            color={isSTO ? SUCCESS_COLOR : ERROR_COLOR}
            show={isComplete}
          />
        </div>
      </div>
      {isComplete && <ResultBadge text={isSTO ? "Identity Verified" : "No Verification"} success={isSTO} />}
    </div>
  );
}

// ============ STEP 3: Transfer ============
export function TransferAnimation({ phase, type }: AnimationProps) {
  const isSTO = type === "sto";
  const color = isSTO ? STO_COLOR : STANDARD_COLOR;
  const isIdle = phase === "idle";
  const isComplete = phase === "complete";
  const showMiddle = phase === "running" || isComplete;

  return (
    <div className="relative w-full h-56 rounded-2xl overflow-hidden shadow-inner" style={{ background: isSTO ? STO_BG : STANDARD_BG }}>
      {/* Compliance badge for STO */}
      {isSTO && showMiddle && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-purple-100 border border-purple-300 shadow-sm">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
            <span className="text-sm font-semibold text-purple-700">Real-time Compliance</span>
            {isComplete && <span className="text-xs px-2 py-0.5 rounded-full bg-green-500 text-white">OK</span>}
          </div>
        </div>
      )}

      <div className="absolute inset-0 flex items-center justify-center pt-8">
        <div className="flex items-center gap-4">
          <PersonAvatar label="Sender" color={color} dimmed={isIdle} />

          <AnimatedArrow color={color} show={showMiddle} />

          {showMiddle && (
            <div className="flex items-center">
              <div className="w-12 h-12 rounded-full bg-gradient-to-r from-green-400 to-emerald-500 flex items-center justify-center shadow-lg animate-pulse">
                <span className="text-xl font-bold text-white">$</span>
              </div>
            </div>
          )}

          <AnimatedArrow color={isSTO ? SUCCESS_COLOR : color} show={isComplete} />

          <PersonAvatar
            label="Receiver"
            color={isSTO ? SUCCESS_COLOR : color}
            show={isComplete}
            status={isSTO ? "verified" : "warning"}
          />
        </div>
      </div>
      {isComplete && <ResultBadge text={isSTO ? "Compliant Transfer" : "Unverified Transfer"} success={isSTO} />}
    </div>
  );
}

// ============ STEP 4: Freeze ============
export function FreezeAnimation({ phase, type }: AnimationProps) {
  const isSTO = type === "sto";
  const color = isSTO ? STO_COLOR : STANDARD_COLOR;
  const isIdle = phase === "idle";
  const isComplete = phase === "complete";
  const showMiddle = phase === "running" || isComplete;

  return (
    <div className="relative w-full h-40 rounded-2xl overflow-hidden shadow-inner" style={{ background: isSTO ? STO_BG : STANDARD_BG }}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex items-center">
          <PersonAvatar label="Suspect" color={ERROR_COLOR} dimmed={isIdle} status="error" />

          <AnimatedArrow color={isSTO ? color : ERROR_COLOR} show={showMiddle} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
            )}
            label={isSTO ? "Admin" : "No Control"}
            color={isSTO ? color : ERROR_COLOR}
            show={showMiddle}
          />

          <AnimatedArrow color={isSTO ? "#0EA5E9" : ERROR_COLOR} show={isComplete} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6 text-cyan-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707" /></svg>
            ) : (
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
            )}
            label={isSTO ? "Frozen" : "Escaped"}
            color={isSTO ? "#0EA5E9" : ERROR_COLOR}
            show={isComplete}
          />
        </div>
      </div>
      {isComplete && <ResultBadge text={isSTO ? "Asset Frozen" : "Cannot Freeze"} success={isSTO} />}
    </div>
  );
}

// ============ STEP 5: Forced Transfer (Recovery) ============
export function ForcedTransferAnimation({ phase, type }: AnimationProps) {
  const isSTO = type === "sto";
  const color = isSTO ? STO_COLOR : STANDARD_COLOR;
  const isIdle = phase === "idle";
  const isComplete = phase === "complete";
  const showMiddle = phase === "running" || isComplete;

  return (
    <div className="relative w-full h-40 rounded-2xl overflow-hidden shadow-inner" style={{ background: isSTO ? STO_BG : STANDARD_BG }}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex items-center">
          <PersonAvatar label="Deceased" color="#64748B" dimmed={isIdle} status="neutral" />

          <AnimatedArrow color={isSTO ? color : "#64748B"} show={showMiddle} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" /></svg>
            ) : (
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
            )}
            label={isSTO ? "Court Order" : "Locked"}
            color={isSTO ? color : ERROR_COLOR}
            show={showMiddle}
          />

          <AnimatedArrow color={isSTO ? SUCCESS_COLOR : "#64748B"} show={isComplete} />

          <PersonAvatar
            label={isSTO ? "Heir" : "Lost Forever"}
            color={isSTO ? SUCCESS_COLOR : "#64748B"}
            show={isComplete}
            status={isSTO ? "verified" : "error"}
          />
        </div>
      </div>
      {isComplete && <ResultBadge text={isSTO ? "Asset Recovered" : "Forever Lost"} success={isSTO} />}
    </div>
  );
}

// ============ STEP 6: Pause ============
export function PauseAnimation({ phase, type }: AnimationProps) {
  const isSTO = type === "sto";
  const color = isSTO ? STO_COLOR : STANDARD_COLOR;
  const isIdle = phase === "idle";
  const isComplete = phase === "complete";
  const showMiddle = phase === "running" || isComplete;

  return (
    <div className="relative w-full h-40 rounded-2xl overflow-hidden shadow-inner" style={{ background: isSTO ? STO_BG : STANDARD_BG }}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex items-center">
          <IconCircle
            icon={<svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>}
            label="Hacker"
            color={ERROR_COLOR}
            dimmed={isIdle}
          />

          <AnimatedArrow color={ERROR_COLOR} show={showMiddle} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
            )}
            label={isSTO ? "Pause All" : "No Pause"}
            color={isSTO ? color : ERROR_COLOR}
            show={showMiddle}
          />

          <AnimatedArrow color={isSTO ? SUCCESS_COLOR : ERROR_COLOR} show={isComplete} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            )}
            label={isSTO ? "Protected" : "Stolen!"}
            color={isSTO ? SUCCESS_COLOR : ERROR_COLOR}
            show={isComplete}
          />
        </div>
      </div>
      {isComplete && <ResultBadge text={isSTO ? "Attack Blocked" : "Funds Stolen"} success={isSTO} />}
    </div>
  );
}

// ============ STEP 7: Lockup ============
export function LockupAnimation({ phase, type }: AnimationProps) {
  const isSTO = type === "sto";
  const color = isSTO ? STO_COLOR : STANDARD_COLOR;
  const isIdle = phase === "idle";
  const isComplete = phase === "complete";
  const showMiddle = phase === "running" || isComplete;

  return (
    <div className="relative w-full h-40 rounded-2xl overflow-hidden shadow-inner" style={{ background: isSTO ? STO_BG : STANDARD_BG }}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex items-center">
          <PersonAvatar label="Investor" color={color} dimmed={isIdle} />

          {showMiddle && (
            <div className="flex flex-col items-center mx-3">
              <span className="text-xs font-medium text-slate-500 mb-1">Sell?</span>
              <AnimatedArrow color={color} show={true} />
            </div>
          )}

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" /></svg>
            )}
            label={isSTO ? "Locked" : "No Lock"}
            color={isSTO ? color : STANDARD_COLOR}
            show={showMiddle}
          />

          <AnimatedArrow color={isSTO ? SUCCESS_COLOR : STANDARD_COLOR} show={isComplete} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" /></svg>
            )}
            label={isSTO ? "Protected" : "Price Dump"}
            color={isSTO ? SUCCESS_COLOR : STANDARD_COLOR}
            show={isComplete}
          />
        </div>
      </div>
      {isComplete && <ResultBadge text={isSTO ? "Lockup Enforced" : "Early Dump Risk"} success={isSTO} />}
    </div>
  );
}

// ============ STEP 8: Document ============
export function DocumentAnimation({ phase, type }: AnimationProps) {
  const isSTO = type === "sto";
  const color = isSTO ? STO_COLOR : STANDARD_COLOR;
  const isIdle = phase === "idle";
  const isComplete = phase === "complete";
  const showMiddle = phase === "running" || isComplete;

  return (
    <div className="relative w-full h-40 rounded-2xl overflow-hidden shadow-inner" style={{ background: isSTO ? STO_BG : STANDARD_BG }}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex items-center">
          <PersonAvatar label="Investor" color={color} dimmed={isIdle} />

          <AnimatedArrow color={color} show={showMiddle} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
            )}
            label={isSTO ? "Documents" : "No Docs"}
            color={isSTO ? color : ERROR_COLOR}
            show={showMiddle}
          />

          <AnimatedArrow color={isSTO ? SUCCESS_COLOR : ERROR_COLOR} show={isComplete} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            )}
            label={isSTO ? "Verified" : "No Info"}
            color={isSTO ? SUCCESS_COLOR : ERROR_COLOR}
            show={isComplete}
          />
        </div>
      </div>
      {isComplete && <ResultBadge text={isSTO ? "Documents On-chain" : "No Transparency"} success={isSTO} />}
    </div>
  );
}

// ============ STEP 9: Interest ============
export function InterestAnimation({ phase, type }: AnimationProps) {
  const isSTO = type === "sto";
  const color = isSTO ? STO_COLOR : STANDARD_COLOR;
  const isIdle = phase === "idle";
  const isComplete = phase === "complete";
  const showMiddle = phase === "running" || isComplete;

  return (
    <div className="relative w-full h-40 rounded-2xl overflow-hidden shadow-inner" style={{ background: isSTO ? STO_BG : STANDARD_BG }}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex items-center">
          <IconCircle
            icon={<svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
            label="Token"
            color={color}
            dimmed={isIdle}
          />

          <AnimatedArrow color={color} show={showMiddle} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 12H4" /></svg>
            )}
            label={isSTO ? "5% APY" : "0%"}
            color={isSTO ? color : "#64748B"}
            show={showMiddle}
          />

          <AnimatedArrow color={isSTO ? SUCCESS_COLOR : "#64748B"} show={isComplete} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
            ) : (
              <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 12H4" /></svg>
            )}
            label={isSTO ? "Earning" : "Nothing"}
            color={isSTO ? SUCCESS_COLOR : "#64748B"}
            show={isComplete}
          />
        </div>
      </div>
      {isComplete && <ResultBadge text={isSTO ? "Yield Active" : "No Yield"} success={isSTO} />}
    </div>
  );
}

// ============ STEP 10: Timelock ============
export function TimelockAnimation({ phase, type }: AnimationProps) {
  const isSTO = type === "sto";
  const color = isSTO ? STO_COLOR : STANDARD_COLOR;
  const isIdle = phase === "idle";
  const isComplete = phase === "complete";
  const showMiddle = phase === "running" || isComplete;

  return (
    <div className="relative w-full h-40 rounded-2xl overflow-hidden shadow-inner" style={{ background: isSTO ? STO_BG : STANDARD_BG }}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex items-center">
          <IconCircle
            icon={<svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>}
            label="Admin"
            color={color}
            dimmed={isIdle}
          />

          <AnimatedArrow color={color} show={showMiddle} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
            )}
            label={isSTO ? "24h Delay" : "Instant"}
            color={isSTO ? color : STANDARD_COLOR}
            show={showMiddle}
          />

          <AnimatedArrow color={isSTO ? SUCCESS_COLOR : ERROR_COLOR} show={isComplete} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
            )}
            label={isSTO ? "Secure" : "Risk!"}
            color={isSTO ? SUCCESS_COLOR : ERROR_COLOR}
            show={isComplete}
          />
        </div>
      </div>
      {isComplete && <ResultBadge text={isSTO ? "Time Protection" : "No Safeguard"} success={isSTO} />}
    </div>
  );
}

// ============ STEP 11: Multisig ============
export function MultisigAnimation({ phase, type }: AnimationProps) {
  const isSTO = type === "sto";
  const color = isSTO ? STO_COLOR : STANDARD_COLOR;
  const isIdle = phase === "idle";
  const isComplete = phase === "complete";
  const showMiddle = phase === "running" || isComplete;

  return (
    <div className="relative w-full h-40 rounded-2xl overflow-hidden shadow-inner" style={{ background: isSTO ? STO_BG : STANDARD_BG }}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex items-center">
          <IconCircle
            icon={<svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>}
            label="Action"
            color={color}
            dimmed={isIdle}
          />

          <AnimatedArrow color={color} show={showMiddle} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6" style={{ color }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
            )}
            label={isSTO ? "2 of 3" : "1 Person"}
            color={isSTO ? color : STANDARD_COLOR}
            show={showMiddle}
          />

          <AnimatedArrow color={isSTO ? SUCCESS_COLOR : ERROR_COLOR} show={isComplete} />

          <IconCircle
            icon={isSTO ? (
              <svg className="w-6 h-6 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
            ) : (
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
            )}
            label={isSTO ? "Secure" : "Risky"}
            color={isSTO ? SUCCESS_COLOR : ERROR_COLOR}
            show={isComplete}
          />
        </div>
      </div>
      {isComplete && <ResultBadge text={isSTO ? "Multi-Sig Active" : "Single Point of Failure"} success={isSTO} />}
    </div>
  );
}
