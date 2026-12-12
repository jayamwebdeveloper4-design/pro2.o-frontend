import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../../components/Icon';
import { useToast } from '../../context/ToastContext';
import { sendClientEmail } from '../../api/taskSubmissionService';
import useSubmitGuard from '../../hooks/useSubmitGuard';
import { formatDescriptionToText } from '../../components/FormattedTaskDescription';

const parseLinks = (linkStr) => {
  if (!linkStr) return [];
  const items = String(linkStr).split(/\n|,/).map((s) => s.trim()).filter(Boolean);
  return items.map((item) => {
    let url = item;
    let description = '';

    if (item.includes('|')) {
      const parts = item.split('|');
      url = parts[0].trim();
      description = parts[1].trim();
    } else if (item.includes('(') && item.endsWith(')')) {
      const match = item.match(/^(.*?)\((.*?)\)$/);
      if (match) {
        url = match[1].trim();
        description = match[2].trim();
      }
    }

    const href = url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
    return { url, href, description };
  });
};

const parseEmails = (emailVal) => {
  if (!emailVal) return [];
  if (Array.isArray(emailVal)) {
    return emailVal.map((e) => String(e || '').trim()).filter(Boolean);
  }
  return String(emailVal)
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
};

const stripHtmlTags = (html) => {
  return formatDescriptionToText(html);
};

const formatSingleLink = (raw) => {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://${trimmed}`;
};

const buildDefaultMessage = (linksList, item, selectedLink = '') => {
  let linkText = '';
  if (selectedLink) {
    linkText = formatSingleLink(selectedLink);
  } else if (linksList && linksList.length > 0) {
    linkText = linksList.map((l) => formatSingleLink(l.url || l.href)).join('\n');
  } else if (item?.completionLink) {
    linkText = formatSingleLink(item.completionLink);
  }

  const updatesCovered = item?.linkDescription?.trim()
    || stripHtmlTags(item?.taskDescription)?.trim()
    || 'Typed manually';

  return `Dear Sir/Ma'am,

Please check the below link for updates

${linkText}

Updates covered:
${updatesCovered}

Let us know if any queries.`;
};

const ClientDetailsModal = ({
  isOpen,
  onClose,
  item,
  selectedLink = '',
  clientDetails: propClientDetails,
  clientsMap = {}
}) => {
  const toast = useToast();
  const [recipientEmail, setRecipientEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const { isSubmitting: isSending, guard } = useSubmitGuard();

  // Close on ESC
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Resolve client details
  const resolveClientDetails = () => {
    if (propClientDetails && (propClientDetails.clientName || propClientDetails.email || propClientDetails.phone)) {
      return propClientDetails;
    }
    if (item?.clientDetails && (item?.clientDetails.clientName || item?.clientDetails.email || item?.clientDetails.phone)) {
      return item.clientDetails;
    }
    const cName = item?.projectId?.clientName;
    if (cName && clientsMap[cName.trim().toLowerCase()]) {
      const matched = clientsMap[cName.trim().toLowerCase()];
      return {
        clientName: matched.clientName || cName,
        phone: matched.phone || '',
        email: matched.email || '',
        _id: matched._id || matched.id || null
      };
    }
    if (cName) {
      return {
        clientName: cName,
        phone: '',
        email: '',
        _id: null
      };
    }
    return null;
  };

  const clientInfo = resolveClientDetails();
  const emailList = parseEmails(clientInfo?.email);
  const linksList = parseLinks(item?.completionLink);
  const projectName = item?.projectId?.projectName || 'Project';
  const taskName = item?.taskName || 'Task';

  // Initialize form fields when item changes or modal opens
  useEffect(() => {
    if (isOpen && item) {
      const resolvedClient = resolveClientDetails();
      const resolvedEmails = parseEmails(resolvedClient?.email);
      const initialEmail = resolvedEmails.length > 0 ? resolvedEmails[0] : (resolvedClient?.email || '');
      const parsedLinks = parseLinks(item?.completionLink);
      const pName = item?.projectId?.projectName || 'Project';
      const tName = item?.taskName || 'Task';

      setRecipientEmail(initialEmail);
      setSubject(`Project Update: ${pName} - ${tName}`);
      setMessage(buildDefaultMessage(parsedLinks, item, selectedLink));
    }
  }, [isOpen, item, selectedLink]);

  if (!isOpen || !item) return null;

  const handleSendEmail = guard(async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const to = recipientEmail.trim();
    if (!to) {
      toast.error('Please enter a recipient email address');
      return;
    }
    if (!subject.trim()) {
      toast.error('Please enter an email subject');
      return;
    }
    if (!message.trim()) {
      toast.error('Please enter email message content');
      return;
    }

    try {
      await sendClientEmail({
        to,
        subject: subject.trim(),
        body: message.trim()
      });
      toast.success('Update email sent successfully!');
      onClose();
    } catch (err) {
      console.error('Error sending client email:', err);
      toast.error(err?.response?.data?.message || err.message || 'Failed to send email');
    }
  });

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity duration-200"
        onClick={onClose}
      />

      {/* Modal Dialog Card */}
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden relative z-10 animate-scale-in flex flex-col w-[95%] max-w-[560px] max-h-[92vh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center font-bold flex-shrink-0 shadow-2xs">
              <Icon name="mail" size={22} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-800 leading-tight truncate">
                Send Update Email
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 max-w-[380px] truncate">
                {projectName} • {taskName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer flex-shrink-0"
            title="Close"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Body / Form */}
        <form onSubmit={handleSendEmail} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Recipient Email (To) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
              <Icon name="alternate_email" size={14} className="text-slate-400" />
              <span>Recipient Email (To):</span>
            </label>
            <input
              type="text"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="client@example.com"
              required
              className="w-full px-3.5 py-2.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-slate-800 placeholder:text-slate-400"
            />
            {/* Quick Email Selection Chips if client has emails */}
            {emailList.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {emailList.map((email, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setRecipientEmail(email)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                      recipientEmail === email
                        ? 'bg-primary text-white border-primary shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Icon name="mail" size={12} />
                    <span>{email}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Subject Line */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
              <Icon name="title" size={14} className="text-slate-400" />
              <span>Subject Line:</span>
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Project Update Subject"
              required
              className="w-full px-3.5 py-2.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-slate-800 placeholder:text-slate-400"
            />
          </div>

          {/* Message Content */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
              <Icon name="notes" size={14} className="text-slate-400" />
              <span>Message Content:</span>
            </label>
            <textarea
              rows={9}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Dear Sir/Ma'am,&#10;&#10;Please check the below link for updates..."
              required
              className="w-full p-3.5 text-xs font-normal text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all leading-relaxed font-sans resize-y min-h-[180px]"
            />
          </div>

          {/* Footer actions inside form */}
          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSending}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isSending}
              className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold transition-all shadow-xs hover:shadow flex items-center gap-2 cursor-pointer hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
            >
              {isSending ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Icon name="send" size={15} />
                  <span>Send Email</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default ClientDetailsModal;
