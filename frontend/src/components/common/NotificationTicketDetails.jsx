import React, { useState, useEffect } from 'react';
import { Ticket, CheckCircle2, Clock, Tag, Calendar, ShoppingBag, Store, Copy, Check, Info } from 'lucide-react';
import { apiRequest } from '../../services/api';

export const isSupportTicketNotif = (notif) => {
  if (!notif) return false;
  const text = `${notif.title || ''} ${notif.desc || ''} ${notif.message || ''}`;
  return /tkt_[a-z0-9]+|support ticket|support reply/i.test(text);
};

export const NotificationTicketDetails = ({ notif }) => {
  const [ticketData, setTicketData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setTicketData(null);
    setExpanded(false);
    setLoading(false);
  }, [notif?.id]);

  if (!isSupportTicketNotif(notif)) return null;

  const handleViewDetails = async () => {
    if (expanded && ticketData) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    if (ticketData) return;
    setLoading(true);
    const res = await apiRequest('/support/tickets');
    setLoading(false);
    if (res?.success && Array.isArray(res.data)) {
      const text = `${notif.title || ''} ${notif.desc || ''} ${notif.message || ''}`;
      const idMatch = text.match(/tkt_[a-z0-9]+/i);
      let found = idMatch
        ? res.data.find((t) => String(t.id || '').toLowerCase() === idMatch[0].toLowerCase())
        : null;
      if (!found && notif.title) {
        const subjectHint = notif.title.replace(/^Support (?:Ticket Resolved|Reply)\s*[—-]\s*/i, '').trim().toLowerCase();
        if (subjectHint) {
          found = res.data.find((t) => String(t.subject || '').toLowerCase() === subjectHint);
        }
      }
      if (!found && res.data.length > 0) {
        found = res.data[0];
      }
      setTicketData(found || false);
    } else {
      setTicketData(false);
    }
  };

  const renderTicketCard = (t) => {
    const st = String(t.status || 'open').toLowerCase();
    const isResolved = st === 'resolved' || st === 'closed';
    const rawMsg = String(t.message || '');
    const marker = '--- AI Chat Transcript ---';
    const hasTranscript = rawMsg.includes(marker);
    const [notePart, transcriptPart] = hasTranscript
      ? rawMsg.split(marker).map((s) => s.trim())
      : [rawMsg.trim(), ''];
    const chatLines = transcriptPart
      ? transcriptPart.split('\n').map((l) => l.trim()).filter(Boolean)
      : [];
    const reply = t.admin_reply || t.adminReply || t.reply || '';

    return (
      <div className="mt-3 rounded-2xl border border-gray-200 bg-gray-50 p-3.5 space-y-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-mono text-gray-500 block">#{t.id} · {t.category || 'General'}</span>
            <h4 className="font-black text-sm text-gray-900">{t.subject}</h4>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase inline-flex items-center gap-1 shrink-0 ${
              isResolved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
            }`}
          >
            {isResolved ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
            {t.status || 'open'}
          </span>
        </div>

        {notePart && (
          <div className="p-2.5 rounded-xl bg-white border border-gray-200">
            <span className="text-[10px] font-black uppercase text-gray-400 block mb-0.5">Issue Details</span>
            <p className="text-xs text-gray-800 whitespace-pre-line">{notePart}</p>
          </div>
        )}

        {chatLines.length > 0 && (
          <div className="p-2.5 rounded-xl bg-white border border-gray-200 space-y-1.5 max-h-52 overflow-y-auto">
            <span className="text-[10px] font-black uppercase text-gray-400 block">AI Chat History</span>
            {chatLines.map((line, idx) => {
              const isAi = /^AI:/i.test(line);
              const colonIdx = line.indexOf(':');
              const body = colonIdx > -1 ? line.slice(colonIdx + 1).trim() : line;
              return (
                <div key={idx} className={`flex ${isAi ? 'justify-start' : 'justify-end'}`}>
                  <div className={`max-w-[85%] rounded-xl px-2.5 py-1.5 text-[11px] ${isAi ? 'bg-gray-100 text-gray-800' : 'bg-[#10151F] text-white'}`}>
                    {body}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {reply && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <span className="text-[10px] font-black uppercase text-emerald-700 block mb-0.5">
              Admin Support Reply
            </span>
            <p className="text-xs font-semibold text-emerald-950 whitespace-pre-line">{reply}</p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="pt-1">
      <button
        type="button"
        onClick={handleViewDetails}
        className="w-full py-2.5 px-4 rounded-xl bg-[#10151F] hover:bg-black text-[#FFD000] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition"
      >
        <Ticket className="w-3.5 h-3.5" />
        <span>{expanded ? 'Hide Ticket Details' : 'View Details'}</span>
      </button>

      {expanded && (
        loading ? (
          <div className="mt-3 p-4 rounded-xl bg-gray-50 border border-gray-200 text-center text-xs font-bold text-gray-500">
            Loading ticket details...
          </div>
        ) : ticketData ? (
          renderTicketCard(ticketData)
        ) : (
          <div className="mt-3 p-4 rounded-xl bg-gray-50 border border-gray-200 text-center text-xs text-gray-500">
            Ticket record is no longer available.
          </div>
        )
      )}
    </div>
  );
};

export const NotificationMetaSummary = ({ notif, hideCodeBox = false }) => {
  const [copied, setCopied] = useState(false);
  if (!notif) return null;

  const title = String(notif.title || '');
  const body = String(notif.desc || notif.message || '');
  const full = `${title} ${body}`;

  const colonIdx = title.indexOf(':');
  const source = colonIdx > 0 && colonIdx < 40 ? title.slice(0, colonIdx).trim() : '';
  const discMatch = full.match(/(\d+%\s*OFF|Flat\s*₹\s*\d+\s*OFF)/i);
  const minMatch = full.match(/above\s*₹\s*(\d+)/i);
  const validMatch = full.match(/Valid\s*till\s*([0-9]{4}-[0-9]{2}-[0-9]{2}|[^\s)]+)/i);
  const codeMatch = full.match(/(?:Use\s*Code|Promo\s*Code|Code)\s*[:\-]?\s*([A-Z0-9_-]{3,20})/i);
  const scopeMatch = body.match(/OFF\s+on\s+(.+?)\s+on\s+orders/i);

  const code = notif.code || (codeMatch ? codeMatch[1].toUpperCase() : '');
  const formattedDate = notif.createdAt
    ? new Date(notif.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : (notif.time || 'Recent');

  const details = [
    source && { icon: Store, label: 'From', value: source },
    discMatch && { icon: Tag, label: 'Discount', value: discMatch[1] },
    minMatch && { icon: ShoppingBag, label: 'Min Order', value: `₹${minMatch[1]}` },
    scopeMatch && { icon: Info, label: 'Applicable On', value: scopeMatch[1] },
    validMatch && { icon: Calendar, label: 'Valid Until', value: validMatch[1] },
    { icon: Clock, label: 'Received', value: formattedDate }
  ].filter(Boolean);

  const handleCopy = () => {
    if (!code) return;
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-3 pt-1">
      {!hideCodeBox && code && (
        <div className="rounded-2xl bg-amber-50 border-2 border-dashed border-amber-400 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-amber-800">
            <span className="flex items-center gap-1">
              <Ticket className="w-3.5 h-3.5" />
              Promo Code
            </span>
            <span>Tap to Copy</span>
          </div>
          <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-amber-200 px-3 py-2">
            <span className="font-black text-sm tracking-widest text-gray-900 select-all">{code}</span>
            <button
              type="button"
              onClick={handleCopy}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-black cursor-pointer transition ${
                copied ? 'bg-emerald-500 text-white' : 'bg-[#10151F] text-[#FFD000]'
              }`}
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied!' : 'Copy'}</span>
            </button>
          </div>
        </div>
      )}

      {details.length > 0 && (
        <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3 space-y-2">
          <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">More Details</p>
          <div className="grid grid-cols-2 gap-2">
            {details.map((d, idx) => {
              const Icon = d.icon;
              return (
                <div key={idx} className="bg-white rounded-xl border border-gray-100 p-2.5">
                  <span className="text-[10px] font-bold text-gray-400 flex items-center gap-1">
                    <Icon className="w-3 h-3 text-gray-400" />
                    {d.label}
                  </span>
                  <p className="text-xs font-black text-gray-900 mt-0.5 break-words">{d.value}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationTicketDetails;
