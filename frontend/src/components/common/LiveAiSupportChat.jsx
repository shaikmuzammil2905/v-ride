import React, { useState, useEffect, useRef } from 'react';
import {
  Bot, Send, RotateCcw, Ticket, CheckCircle2, Clock,
  ArrowLeft, ChevronRight, Upload, Sparkles
} from 'lucide-react';
import { apiRequest, uploadMediaToS3 } from '../../services/api';
import { getSocket } from '../../services/socket';

const ROLE_MENUS = {
  customer: [
    {
      id: 'Ride Booking',
      label: 'Ride Booking & Fare',
      icon: '🚕',
      subIssues: [
        {
          label: 'Driver delayed / not moving',
          answer: 'You can check live rider GPS on the Track screen or call the rider directly. If delayed over 10 mins, you can cancel and rebook without penalty.'
        },
        {
          label: 'Fare or surge question',
          answer: 'Fares are computed from city base fare + per-km distance + active surge rules shown before booking. Need a fare review? Raise a ticket below.'
        },
        {
          label: 'Lost item in ride',
          answer: 'Please raise a priority ticket with your Ride ID and item description so our team can connect you with the rider immediately.'
        }
      ]
    },
    {
      id: 'Food Order',
      label: 'Food Order Issue',
      icon: '🍔',
      subIssues: [
        {
          label: 'Order is delayed',
          answer: 'Live preparation and rider pickup status are shown on Track Order. If delayed significantly, raise a ticket for priority support.'
        },
        {
          label: 'Missing or wrong item',
          answer: 'We are sorry about that! Please attach a photo or mention the missing item and raise a ticket — refunds are credited to your Wallet.'
        },
        {
          label: 'Coupon / Offer not applying',
          answer: 'Verify the minimum order value and expiry date on the promo code. You can copy active codes directly from Notifications.'
        }
      ]
    },
    {
      id: 'Parcel Delivery',
      label: 'Parcel Delivery',
      icon: '📦',
      subIssues: [
        {
          label: 'OTP / Receiver verification issue',
          answer: 'Both pickup and drop require the 4-digit OTP shown on your active Parcel screen. Share the Drop OTP only upon handoff.'
        },
        {
          label: 'Parcel delayed or damaged',
          answer: 'Raise a ticket with your Parcel ID and photo attachment so our support team can investigate immediately.'
        }
      ]
    },
    {
      id: 'Payments & Wallet',
      label: 'Payments & Wallet',
      icon: '💳',
      subIssues: [
        {
          label: 'Refund pending',
          answer: 'Cancelled order & ride refunds are credited to your V RIDE Wallet within 15 minutes (or 3–5 business days for Razorpay bank/UPI).'
        },
        {
          label: 'Payment deducted but failed',
          answer: 'Failed Razorpay/UPI transactions are auto-reversed within 24–48 hours. Share your transaction details in a ticket if not received.'
        }
      ]
    }
  ],
  vendor: [
    {
      id: 'Payouts & Settlements',
      label: 'Payouts & Settlements',
      icon: '💰',
      subIssues: [
        {
          label: 'Payout / Settlement pending',
          answer: 'Settlement requests are reviewed by Admin and transferred directly to your primary bank account. Check Wallet → Payouts for live status.'
        },
        {
          label: 'Update bank / UPI details',
          answer: 'Go to Profile → Bank & Payout Accounts to add or switch your primary bank account.'
        },
        {
          label: 'Commission & net earnings query',
          answer: 'Net earnings = Gross Item Total minus Platform Commission. Delivery fees go to the rider. Open Reports to download detailed CSVs.'
        }
      ]
    },
    {
      id: 'Order & Rider',
      label: 'Order & Rider Issue',
      icon: '🛵',
      subIssues: [
        {
          label: 'Rider delayed for pickup',
          answer: 'Once an order is marked Ready, nearby riders are dispatched automatically. Raise a ticket with the Order ID if no rider has arrived.'
        },
        {
          label: 'Customer cancelled / wrong order',
          answer: 'Raise a ticket with the Order ID and reason so our team can review compensation.'
        }
      ]
    },
    {
      id: 'Documents & Store',
      label: 'Documents & Store',
      icon: '📄',
      subIssues: [
        {
          label: 'Update FSSAI / GST / KYC',
          answer: 'Go to Profile → Business Documents and use "Upload / Update Document" to attach your latest certificate.'
        },
        {
          label: 'Store timings or menu sync',
          answer: 'You can update Operating Hours in Profile → Store Settings and toggle item availability anytime in the Menu tab.'
        }
      ]
    }
  ],
  rider: [
    {
      id: 'Payouts & Wallet',
      label: 'Payouts & Wallet',
      icon: '💳',
      subIssues: [
        {
          label: 'Withdrawal request status',
          answer: 'Withdrawals are processed after checking any pending cash commission dues. Track status in Wallet → Payout Requests.'
        },
        {
          label: 'Cash commission due query',
          answer: 'Platform commission from Cash trips can be settled anytime from Rider Wallet using Pay Now.'
        },
        {
          label: 'Change bank account / UPI',
          answer: 'Go to Profile → Bank & Payouts to update or switch your primary settlement account.'
        }
      ]
    },
    {
      id: 'Trip & Earnings',
      label: 'Trip & Earnings',
      icon: '🏍️',
      subIssues: [
        {
          label: 'Trip fare / earning mismatch',
          answer: 'Check History → Tap the trip to view exact fare, platform fee, and net payout. Raise a ticket with the Trip ID if something looks off.'
        },
        {
          label: 'Customer cancelled or no-show',
          answer: 'If a customer did not show up at pickup, raise a ticket with the Trip ID for cancellation review.'
        }
      ]
    },
    {
      id: 'Documents & Vehicle',
      label: 'Documents & Vehicle',
      icon: '🪪',
      subIssues: [
        {
          label: 'Update DL / RC / Insurance',
          answer: 'Open Profile → Documents & KYC to view existing files or upload renewed documents.'
        },
        {
          label: 'Change registered vehicle',
          answer: 'You can update your vehicle details in Profile → Vehicle Details or raise a ticket for Admin approval.'
        }
      ]
    },
    {
      id: 'App & GPS',
      label: 'App & GPS Issues',
      icon: '📍',
      subIssues: [
        {
          label: 'Not receiving ride/order requests',
          answer: 'Ensure your duty toggle is ON DUTY, GPS location permission is enabled, and you are inside an active service zone.'
        }
      ]
    }
  ]
};

const matchFreeTextAiReply = (text, menus) => {
  const q = text.toLowerCase();
  for (const cat of menus) {
    for (const sub of cat.subIssues) {
      const words = sub.label.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
      if (words.some((w) => q.includes(w))) {
        return { category: cat.id, answer: sub.answer };
      }
    }
  }
  if (/refund|wallet|money|upi|razorpay|pay|payout|bank|withdraw/.test(q)) {
    return {
      category: 'Payments & Wallet',
      answer: 'For payment, refund, or payout issues, check your Wallet history first. If the amount is still pending, you can raise a support ticket below with your Order/Transaction ID.'
    };
  }
  if (/document|kyc|fssai|gst|license|rc|insurance/.test(q)) {
    return {
      category: 'Documents & KYC',
      answer: 'You can view or upload updated documents directly in your Profile → Documents section, or raise a ticket below for manual verification.'
    };
  }
  return {
    category: menus[0]?.id || 'General',
    answer: 'Thanks for sharing that! You can pick one of the categories above for instant help, or tap "Raise Support Ticket" below so our team can resolve this for you.'
  };
};

export const LiveAiSupportChat = ({
  role = 'customer', // 'customer' | 'vendor' | 'rider'
  userId,
  userName = 'User',
  onBack,
  fullPage = true,
  onTicketCreated,
  showToast
}) => {
  const menus = ROLE_MENUS[role] || ROLE_MENUS.customer;
  const [viewMode, setViewMode] = useState('chat'); // 'chat' | 'tickets'
  const [tickets, setTickets] = useState([]);
  const [selectedTicket, setSelectedTicket] = useState(null);

  const buildInitialMessages = () => [
    {
      id: 'ai_welcome',
      sender: 'ai',
      text: `Hi ${userName}! 👋 I'm V RIDE AI Support. Please select an issue category below or type your question:`,
      showCategories: true
    }
  ];

  const [messages, setMessages] = useState(buildInitialMessages);
  const [inputText, setInputText] = useState('');
  const [activeCategory, setActiveCategory] = useState(menus[0]?.id || 'General');
  const [activeSubIssue, setActiveSubIssue] = useState('');
  const [showTicketComposer, setShowTicketComposer] = useState(false);
  const [ticketNote, setTicketNote] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const chatEndRef = useRef(null);

  const loadTickets = async () => {
    const res = await apiRequest('/support/tickets');
    if (res?.success && Array.isArray(res.data)) {
      const mine = res.data.filter(
        (t) =>
          !userId ||
          t.user_id === userId ||
          t.userId === userId ||
          (t.role === role && t.user_name === userName)
      );
      setTickets(mine);
    }
  };

  useEffect(() => {
    loadTickets();
    const socket = getSocket();
    if (!socket) return undefined;
    const onTicketUpdated = (updated) => {
      if (!updated?.id) return;
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)));
      setSelectedTicket((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
    };
    socket.on('ticket:updated', onTicketUpdated);
    return () => socket.off('ticket:updated', onTicketUpdated);
  }, [userId, role]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, showTicketComposer]);

  const handleSelectCategory = (cat) => {
    setActiveCategory(cat.id);
    setActiveSubIssue('');
    setShowTicketComposer(false);
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, sender: 'user', text: `${cat.icon} ${cat.label}` },
      {
        id: `ai_${Date.now() + 1}`,
        sender: 'ai',
        text: `Got it! Which ${cat.label} issue can I help you with?`,
        subIssues: cat.subIssues,
        categoryId: cat.id
      }
    ]);
  };

  const handleSelectSubIssue = (sub, categoryId) => {
    setActiveCategory(categoryId || activeCategory);
    setActiveSubIssue(sub.label);
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, sender: 'user', text: sub.label },
      {
        id: `ai_${Date.now() + 1}`,
        sender: 'ai',
        text: sub.answer,
        showResolutionActions: true
      }
    ]);
  };

  const handleSendText = (e) => {
    e.preventDefault();
    const clean = inputText.trim();
    if (!clean) return;
    setInputText('');
    const matched = matchFreeTextAiReply(clean, menus);
    setActiveCategory(matched.category);
    setActiveSubIssue(clean.slice(0, 60));
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, sender: 'user', text: clean },
      {
        id: `ai_${Date.now() + 1}`,
        sender: 'ai',
        text: matched.answer,
        showResolutionActions: true
      }
    ]);
  };

  const handleSolved = () => {
    setShowTicketComposer(false);
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, sender: 'user', text: '✓ This solved my issue' },
      {
        id: `ai_${Date.now() + 1}`,
        sender: 'ai',
        text: 'Glad I could help! Feel free to select another category anytime if you need more assistance.',
        showCategories: true
      }
    ]);
  };

  const handleUploadAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadMediaToS3(file, 'support-attachments');
      const url = res?.url || res?.data?.url || res?.fileUrl || '';
      if (url) {
        setAttachmentUrl(url);
        showToast?.('Screenshot attached!');
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          setAttachmentUrl(String(reader.result || ''));
          showToast?.('Screenshot attached!');
        };
        reader.readAsDataURL(file);
      }
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    const transcript = messages
      .filter((m) => m.id !== 'ai_welcome')
      .map((m) => `${m.sender === 'user' ? userName : 'AI'}: ${m.text}`)
      .join('\n');
    const notePart = ticketNote.trim() ? `${ticketNote.trim()}\n\n` : '';
    const summaryText = transcript
      ? `${notePart}--- AI Chat Transcript ---\n${transcript}`
      : (ticketNote.trim() || activeSubIssue || 'Support requested via AI Chat');
    setSubmitting(true);
    const res = await apiRequest('/support/ticket', {
      method: 'POST',
      body: JSON.stringify({
        userId,
        userName,
        role,
        category: activeCategory,
        subject: activeSubIssue || `${activeCategory} Support`,
        message: summaryText,
        attachmentUrl: attachmentUrl || null
      })
    });
    setSubmitting(false);
    if (res && !res.success) {
      showToast?.(res.message || 'Unable to submit ticket');
      return;
    }
    const created = res?.ticket || {
      id: 'tkt_' + Date.now(),
      category: activeCategory,
      subject: activeSubIssue || `${activeCategory} Support`,
      message: summaryText,
      status: 'open',
      created_at: new Date().toISOString()
    };
    setTickets((prev) => [created, ...prev]);
    setTicketNote('');
    setAttachmentUrl('');
    setShowTicketComposer(false);
    onTicketCreated?.(created);
    showToast?.('Support ticket raised!');
    setMessages((prev) => [
      ...prev,
      {
        id: `ai_tkt_${Date.now()}`,
        sender: 'ai',
        text: `Ticket ${created.id} has been created under "${activeCategory}". Our support team will review and reply shortly. You can track it anytime under "My Tickets".`,
        showCategories: true
      }
    ]);
  };

  return (
    <div className={fullPage ? 'fixed inset-0 !mt-0 z-50 bg-[#F4F6FA] flex flex-col text-xs' : 'space-y-3 text-xs'}>
      {/* Top AI Bar & Mode Switch */}
      <header className={`bg-[#10151F] text-white px-3.5 py-3 flex items-center justify-between gap-2 shadow-md shrink-0 border-b border-white/10 ${fullPage ? '' : 'rounded-2xl'}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4 text-white" />
            </button>
          )}
          <div className="w-9 h-9 rounded-xl bg-[#FFD000] text-[#10151F] flex items-center justify-center shrink-0 shadow-xs">
            <Bot className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-black text-sm text-white leading-tight truncate">AI Support</h3>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="text-[10px] text-emerald-300 font-bold">Online · Instant Help</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {viewMode === 'chat' && (
            <button
              type="button"
              onClick={() => {
                setMessages(buildInitialMessages());
                setShowTicketComposer(false);
              }}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-gray-200 flex items-center justify-center cursor-pointer active:scale-95 transition"
              title="Restart AI Chat"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSelectedTicket(null);
              const nextMode = viewMode === 'chat' ? 'tickets' : 'chat';
              setViewMode(nextMode);
              if (nextMode === 'tickets') loadTickets();
            }}
            className={`h-9 px-3 rounded-xl text-[11px] font-black cursor-pointer transition flex items-center gap-1.5 border ${
              viewMode === 'tickets'
                ? 'bg-[#FFD000] text-[#10151F] border-[#FFD000]'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/10'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>{viewMode === 'tickets' ? 'Live Chat' : `Tickets (${tickets.length})`}</span>
          </button>
        </div>
      </header>

      {viewMode === 'tickets' ? (
        <div className={fullPage ? 'flex-1 overflow-y-auto p-4 max-w-2xl w-full mx-auto' : ''}>
          <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
          {selectedTicket ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="inline-flex items-center gap-1 text-[11px] font-black text-gray-600 hover:text-gray-900 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Tickets</span>
              </button>
              <div className="p-3.5 rounded-2xl bg-[#10151F] text-white space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-gray-400">{selectedTicket.id}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    String(selectedTicket.status || '').toLowerCase() === 'resolved'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-[#FFD000]/20 text-[#FFD000]'
                  }`}>
                    {selectedTicket.status || 'open'}
                  </span>
                </div>
                <h4 className="font-black text-sm">{selectedTicket.subject}</h4>
                <p className="text-[10px] text-gray-300">{selectedTicket.category}</p>
              </div>
              {(() => {
                const rawMsg = String(selectedTicket.message || '');
                const marker = '--- AI Chat Transcript ---';
                const hasTranscript = rawMsg.includes(marker);
                const [notePart, transcriptPart] = hasTranscript
                  ? rawMsg.split(marker).map((s) => s.trim())
                  : [rawMsg.trim(), ''];
                const chatLines = transcriptPart
                  ? transcriptPart.split('\n').map((l) => l.trim()).filter(Boolean)
                  : [];
                return (
                  <div className="space-y-2.5">
                    {notePart && (
                      <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                        <span className="text-[10px] font-black uppercase text-gray-400 block mb-1">Your Message</span>
                        <p className="text-xs text-gray-800 whitespace-pre-line">{notePart}</p>
                      </div>
                    )}
                    {chatLines.length > 0 && (
                      <div className="p-3 rounded-xl bg-[#F4F6FA] border border-gray-200 space-y-2">
                        <span className="text-[10px] font-black uppercase text-gray-500 block">AI Chat History</span>
                        {chatLines.map((line, idx) => {
                          const isAi = /^AI:/i.test(line);
                          const colonIdx = line.indexOf(':');
                          const body = colonIdx > -1 ? line.slice(colonIdx + 1).trim() : line;
                          return (
                            <div key={idx} className={`flex ${isAi ? 'justify-start' : 'justify-end'}`}>
                              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs ${isAi ? 'bg-white border border-gray-200 text-gray-800' : 'bg-[#10151F] text-white'}`}>
                                <p className="whitespace-pre-line">{body}</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
              {(selectedTicket.admin_reply || selectedTicket.adminReply || selectedTicket.reply) ? (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="text-[10px] font-black uppercase text-emerald-700 block mb-1">Support Team Reply</span>
                  <p className="text-xs font-semibold text-emerald-950 whitespace-pre-line">
                    {selectedTicket.admin_reply || selectedTicket.adminReply || selectedTicket.reply}
                  </p>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] font-semibold text-amber-900">
                  {String(selectedTicket.status || '').toLowerCase() === 'resolved'
                    ? 'This ticket has been marked as resolved by V RIDE Support.'
                    : 'Waiting for Support Team reply...'}
                </div>
              )}
            </div>
          ) : tickets.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <Ticket className="w-7 h-7 text-gray-300 mx-auto" />
              <p className="text-xs font-bold text-gray-500">No support tickets yet</p>
              <button
                type="button"
                onClick={() => setViewMode('chat')}
                className="px-4 py-2 rounded-xl bg-[#FFD000] text-[#10151F] text-xs font-black cursor-pointer"
              >
                Start AI Chat
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {tickets.map((t) => {
                const st = String(t.status || 'open').toLowerCase();
                const isDone = st === 'resolved' || st === 'closed';
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTicket(t)}
                    className="w-full text-left p-3 rounded-xl bg-gray-50 hover:bg-amber-50/50 border border-gray-200 flex items-center justify-between gap-2 cursor-pointer transition"
                  >
                    <div className="min-w-0">
                      <p className="font-black text-gray-900 truncate">{t.subject}</p>
                      <p className="text-[10px] text-gray-500">{t.category} · {t.id}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                          isDone ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isDone ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        {t.status || 'open'}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          </div>
        </div>
      ) : (
        /* Live AI Chat Window */
        <div className={fullPage ? 'flex-1 flex flex-col min-h-0 max-w-2xl w-full mx-auto' : 'bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs flex flex-col'}>
          <div className={`px-3.5 py-4 space-y-3.5 overflow-y-auto bg-[#F4F6FA] ${fullPage ? 'flex-1' : 'max-h-[430px]'}`}>
            <div className="flex justify-center">
              <span className="px-3 py-1 rounded-full bg-white border border-gray-200 text-[10px] font-bold text-gray-500 shadow-2xs">
                Today · V RIDE AI Assistant
              </span>
            </div>

            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`flex items-start gap-2 max-w-[88%] ${m.sender === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                  {m.sender === 'ai' && (
                    <div className="w-6 h-6 rounded-lg bg-[#10151F] text-[#FFD000] flex items-center justify-center shrink-0 mt-1">
                      <Bot className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.sender === 'user'
                          ? 'bg-[#10151F] text-white rounded-br-xs font-semibold shadow-sm'
                          : 'bg-white text-gray-800 border border-gray-200/80 rounded-bl-xs shadow-xs'
                      }`}
                    >
                      {m.sender === 'ai' && (
                        <span className="text-[9px] font-black uppercase tracking-wider text-amber-600 flex items-center gap-1 mb-0.5">
                          <Sparkles className="w-2.5 h-2.5" /> V RIDE AI
                        </span>
                      )}
                      <p className="whitespace-pre-line">{m.text}</p>
                    </div>

                    {/* AI Category Menu */}
                    {m.showCategories && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
                        {menus.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => handleSelectCategory(cat)}
                            className="w-full text-left px-3 py-2.5 rounded-xl bg-white hover:bg-amber-50/70 border border-gray-200 hover:border-[#FFD000] font-bold text-gray-800 flex items-center justify-between gap-2 transition cursor-pointer shadow-2xs active:scale-[0.99]"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-sm shrink-0">
                                {cat.icon}
                              </span>
                              <span className="truncate">{cat.label}</span>
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* AI Sub-Issue Menu */}
                    {Array.isArray(m.subIssues) && (
                      <div className="flex flex-wrap gap-1.5 w-full">
                        {m.subIssues.map((sub) => (
                          <button
                            key={sub.label}
                            type="button"
                            onClick={() => handleSelectSubIssue(sub, m.categoryId)}
                            className="px-3 py-1.5 rounded-full bg-white hover:bg-[#FFD000] border border-gray-200 hover:border-[#FFD000] text-gray-800 font-bold text-[11px] transition cursor-pointer shadow-2xs active:scale-95"
                          >
                            {sub.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* AI Resolution Actions */}
                    {m.showResolutionActions && (
                      <div className="flex flex-wrap gap-2 w-full">
                        <button
                          type="button"
                          onClick={handleSolved}
                          className="px-3.5 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-black text-[11px] cursor-pointer transition"
                        >
                          ✓ Solved my issue
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowTicketComposer(true)}
                          className="px-3.5 py-1.5 rounded-full bg-[#FFD000] hover:bg-amber-400 text-[#10151F] font-black text-[11px] cursor-pointer shadow-2xs transition"
                        >
                          🎫 Raise Support Ticket
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {showTicketComposer && (
              <form
                onSubmit={handleCreateTicket}
                className="bg-white rounded-2xl border border-amber-300 p-3.5 space-y-2.5 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-xs text-gray-900">
                    Raise Ticket · {activeCategory}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTicketComposer(false)}
                    className="text-[10px] font-bold text-gray-400 hover:text-gray-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={ticketNote}
                  onChange={(e) => setTicketNote(e.target.value)}
                  placeholder="Add order/trip ID or extra details (optional)..."
                  className="w-full p-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="px-2.5 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-[11px] font-bold text-gray-700 inline-flex items-center gap-1 cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>{uploading ? 'Uploading...' : attachmentUrl ? 'Attached ✓' : 'Attach Image'}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleUploadAttachment} />
                  </label>
                  <button
                    type="submit"
                    disabled={submitting || uploading}
                    className="px-4 py-2 rounded-xl bg-[#10151F] text-[#FFD000] font-black text-xs cursor-pointer"
                  >
                    {submitting ? 'Submitting...' : 'Submit Ticket'}
                  </button>
                </div>
              </form>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Chat Input Bar */}
          <form onSubmit={handleSendText} className="p-3 bg-white border-t border-gray-200 flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type your message or question..."
              className="flex-1 px-4 py-2.5 rounded-full bg-gray-100 border border-gray-200 text-xs font-medium focus:outline-none focus:bg-white focus:border-[#FFD000] transition"
            />
            <button
              type="submit"
              className="w-10 h-10 rounded-full bg-[#10151F] hover:bg-black text-[#FFD000] flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition shadow-sm"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default LiveAiSupportChat;
