import React, { useState, useEffect } from 'react';
import {
  HelpCircle, MessageSquare, Phone, ChevronDown, CheckCircle2,
  Upload, Trash2, ArrowLeft
} from 'lucide-react';
import { apiRequest, uploadMediaToS3 } from '../../services/api';
import { useApp } from '../../context/AppContext';
import LiveAiSupportChat from '../common/LiveAiSupportChat';

export const SupportScreen = ({ onBack }) => {
  const { currentUser } = useApp();
  const [openFaq, setOpenFaq] = useState(null);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Ride Booking');
  const [message, setMessage] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [ticketSent, setTicketSent] = useState(false);
  const [tickets, setTickets] = useState([]);

  useEffect(() => {
    const uid = currentUser?.id || 'usr_srilatha';
    apiRequest('/support/tickets').then((res) => {
      if (res?.success && Array.isArray(res.data)) {
        setTickets(res.data.filter((t) => !t.user_id || t.user_id === uid || t.userId === uid));
      }
    });
  }, [currentUser?.id]);

  const faqs = [
    {
      q: 'How is the ride fare calculated?',
      a: 'Fares are calculated using transparent base rates plus distance (per-km) set by city rules, with zero hidden charges.'
    },
    {
      q: 'Can I track my parcel delivery live?',
      a: 'Yes! V RIDE provides real-time GPS tracking from doorstep pickup to delivery, along with two-factor OTP verification.'
    },
    {
      q: 'How do Razorpay payments & refunds work?',
      a: 'All UPI, Card, and Wallet top-ups are processed via Razorpay. Refunds are credited within 15 minutes to your V RIDE Wallet.'
    },
    {
      q: 'How do I use promo coupons?',
      a: 'Enter promo code VRIDE20 during checkout in Food or FIRST50 on your first ride to get instant discounts.'
    }
  ];

  const handleFileAttach = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploading(true);
    const res = await uploadMediaToS3(file, 'support-attachments');
    setUploading(false);
    if (res?.success && res.data?.url) {
      setAttachmentUrl(res.data.url);
    } else {
      setAttachmentUrl('');
      setUploadError(res?.message || 'Unable to upload screenshot. You can still submit the ticket.');
    }
  };

  const handleSubmitTicket = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!message.trim()) return;

    const payload = {
      userId: currentUser?.id || 'usr_srilatha',
      userName: currentUser?.name || 'Sri Latha',
      category,
      subject: subject.trim() || `${category} Support Request`,
      message: message.trim(),
      attachmentUrl
    };

    const res = await apiRequest('/support/ticket', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    if (!res?.success) {
      setSubmitError('Unable to submit ticket right now. Please try again.');
      return;
    }

    const newTicket = res.ticket || res.data || {
      id: `tkt_${Date.now()}`,
      ...payload,
      status: 'open',
      createdAt: new Date().toISOString()
    };

    setTicketSent(true);
    setTickets((prev) => [newTicket, ...prev]);
    setSubject('');
    setMessage('');
    setAttachmentUrl('');
    setTimeout(() => setTicketSent(false), 1800);
  };

  const handleDeleteTicket = async (id) => {
    const res = await apiRequest(`/support/tickets/${id}`, { method: 'DELETE' });
    if (res?.success) {
      setTickets((prev) => prev.filter((t) => t.id !== id));
    } else {
      setSubmitError(res?.message || 'Unable to delete ticket right now.');
    }
  };

  return (
    <div className="flex flex-col bg-[#f8f9fa] pb-2 select-none">
      {/* Dark Header */}
      <div className="relative bg-[#0b0e14] text-white px-4 py-4 overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {onBack && (
              <button
                onClick={onBack}
                className="p-1.5 rounded-full glass-btn-dark text-white active:scale-95"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h1 className="text-base font-black text-white">24/7 Help & Support Panel</h1>
              <p className="text-[10px] text-gray-300">Live Ticket Tracking · Fast Resolution</p>
            </div>
          </div>
          <span className="text-[10px] font-black bg-[#FFD600] text-black px-2 py-0.5 rounded-full">
            LIVE HELP
          </span>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-[#FFD600]"></div>
      </div>

      <div className="p-4 space-y-4">
        {/* Quick Contact Card */}
        <div className="rounded-2xl bg-yellow-50 border border-yellow-200 p-4 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-xs text-gray-900">Need Immediate Help?</h3>
            <p className="text-[11px] text-gray-600">Call our Hyderabad 24/7 helpline</p>
          </div>
          <a
            href="tel:+9118002008743"
            className="glass-btn-dark px-3 py-2 rounded-xl text-white font-bold text-xs flex items-center gap-1.5"
          >
            <Phone className="w-3.5 h-3.5 text-[#FFD600]" />
            <span>1800-200-8743</span>
          </a>
        </div>

        {/* Live AI Support Chat (Menu-guided + Ticket Escalation) */}
        <LiveAiSupportChat
          role="customer"
          userId={currentUser?.id || 'usr_srilatha'}
          userName={currentUser?.name || 'Customer'}
          onBack={onBack}
        />

        {/* FAQs */}
        <div className="space-y-2">
          <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Frequently Asked Questions</h2>
          <div className="space-y-2">
            {faqs.map((faq, idx) => (
              <div key={idx} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-xs">
                <button
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full p-3.5 flex items-center justify-between text-left text-xs font-bold text-gray-800"
                >
                  <span>{faq.q}</span>
                  <ChevronDown className={`w-4 h-4 text-gray-400 transition transform ${openFaq === idx ? 'rotate-180' : ''}`} />
                </button>
                {openFaq === idx && (
                  <div className="p-3.5 pt-0 text-xs text-gray-600 leading-relaxed border-t border-gray-50">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SupportScreen;
