import Icon from './Icon';
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';

import { getRequestCommunications, sendCommunication, deleteCommunications } from '../api/requestsService';
import { toggleEmployeeReplyAccess } from '../api/employeeService';
import chatWebSocketService from '../api/chatWebSocketService';

import { useToast } from '../context/ToastContext';
import { useConfirmation } from '../context/ConfirmationContext';

const BASE_URL = import.meta.env.VITE_IMAGE_URL || 'http://localhost:5000';

const resolveFileUrl = (path) => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) return path;
  return `${BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
};

const getFilename = (path) => {
  if (!path) return '';
  return path.split('/').pop();
};

const isImage = (path) => {
  if (!path) return false;
  const ext = path.split('.').pop().toLowerCase();
  return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext);
};

// WhatsApp Time Formatter in IST (e.g. 02:31 pm)
const formatWhatsAppTime = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata'
  });
};

// WhatsApp Date Separator Label (e.g. TODAY, YESTERDAY, 30 Sept 2026)
const getWhatsAppDateLabel = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (d.toDateString() === today.toDateString()) return 'TODAY';
  if (d.toDateString() === yesterday.toDateString()) return 'YESTERDAY';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

// Detect URLs and Email addresses, converting them into clickable links that open in a new tab
const renderMessageWithLinks = (text) => {
  if (!text) return null;

  // Regex to detect http/https urls, www. urls, and email addresses
  const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;

  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = urlRegex.exec(text)) !== null) {
    const rawMatch = match[0];
    const matchStart = match.index;

    // Push preceding text
    if (matchStart > lastIndex) {
      parts.push(text.slice(lastIndex, matchStart));
    }

    // Clean trailing punctuation attached to URL
    let cleanUrl = rawMatch;
    let trailingPunct = '';
    const punctMatch = cleanUrl.match(/[.,!?:;)\]]+$/);
    if (punctMatch) {
      trailingPunct = punctMatch[0];
      cleanUrl = cleanUrl.slice(0, -trailingPunct.length);
    }

    let href = cleanUrl;
    if (cleanUrl.includes('@') && !cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      href = `mailto:${cleanUrl}`;
    } else if (cleanUrl.toLowerCase().startsWith('www.')) {
      href = `https://${cleanUrl}`;
    }

    parts.push(
      <a
        key={matchStart}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="text-[#027eb5] hover:text-[#015f8a] underline underline-offset-2 break-all font-semibold hover:opacity-90 inline-flex items-center gap-0.5 cursor-pointer"
        title={href}
      >
        <span>{cleanUrl}</span>
        <span className="inline-block text-[11px] opacity-75 no-underline ml-0.5">↗</span>
      </a>
    );

    if (trailingPunct) {
      parts.push(trailingPunct);
    }

    lastIndex = matchStart + rawMatch.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : text;
};

export default function RequestChatModal({
  request,
  currentUserRole,
  currentUserName,
  onClose,
  onStatusUpdated,
  readOnly = false,
  inline = false,
  onBack = null,
  onReplyAccessToggled = null,
  focusTrigger = 0
}) {
  const toast = useToast();
  const confirm = useConfirmation();
  const authUser = useSelector((state) => state.auth.user);
  const [communications, setCommunications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [wsStatus, setWsStatus] = useState(chatWebSocketService.getStatus());

  // Bulk Selection (Admin Only)
  const [selectedCommIds, setSelectedCommIds] = useState([]);

  // New message form states
  const [messageText, setMessageText] = useState('');
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [attachmentPreview, setAttachmentPreview] = useState(null);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  // Generate and cleanup preview URL for image attachments
  useEffect(() => {
    if (attachmentFile && (attachmentFile.type?.startsWith('image/') || isImage(attachmentFile.name || ''))) {
      const url = URL.createObjectURL(attachmentFile);
      setAttachmentPreview(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    } else {
      setAttachmentPreview(null);
    }
  }, [attachmentFile]);

  // Auto-resize textarea like WhatsApp Web (1-line default, grows up to 120px, then scrolls)
  const adjustTextareaHeight = (target) => {
    const el = target || textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const scrollHeight = el.scrollHeight;
    const minHeight = 24;
    const maxHeight = 120;

    if (!el.value) {
      el.style.height = `${minHeight}px`;
      el.style.overflowY = 'hidden';
    } else if (scrollHeight <= maxHeight) {
      el.style.height = `${Math.max(scrollHeight, minHeight)}px`;
      el.style.overflowY = 'hidden';
    } else {
      el.style.height = `${maxHeight}px`;
      el.style.overflowY = 'auto';
    }
  };

  useEffect(() => {
    adjustTextareaHeight();
  }, [messageText]);

  const isAdmin = currentUserRole?.toLowerCase() === 'admin' || currentUserRole?.toLowerCase() === 'subadmin';
  const isEmployee = currentUserRole?.toLowerCase() === 'employee';
  const isReadOnlyMode = isAdmin ? false : Boolean(readOnly);

  const chatPartnerName = isEmployee
    ? 'Management'
    : (request.employeeName ? request.employeeName : 'Employee');

  const [employeeReplyAccess, setEmployeeReplyAccess] = useState(Boolean(request.replyAccess));
  const [showReplyAccessModal, setShowReplyAccessModal] = useState(false);

  useEffect(() => {
    setEmployeeReplyAccess(Boolean(request.replyAccess));
  }, [request.replyAccess, request.employeeId]);

  // Auto-focus the message input box when an employee/thread is selected, switched, or clicked
  useEffect(() => {
    if (!isReadOnlyMode) {
      const timer = setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus({ preventScroll: true });
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [request?._id, request?.id, request?.employeeId, isReadOnlyMode, focusTrigger]);

  // Handle Ctrl+V / Clipboard image pasting into chat
  const handlePasteImage = (e) => {
    if (isReadOnlyMode) return;

    const clipboardData = e.clipboardData || window.clipboardData;
    if (!clipboardData) return;

    let imageFile = null;
    const items = clipboardData.items;

    if (items && items.length > 0) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            imageFile = blob;
            break;
          }
        }
      }
    }

    if (!imageFile && clipboardData.files && clipboardData.files.length > 0) {
      for (let i = 0; i < clipboardData.files.length; i++) {
        const file = clipboardData.files[i];
        if (file.type && file.type.startsWith('image/')) {
          imageFile = file;
          break;
        }
      }
    }

    if (imageFile) {
      e.preventDefault();
      e.stopPropagation();

      const mimeType = imageFile.type || 'image/png';
      const ext = mimeType.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
      const fileName =
        imageFile.name && imageFile.name !== 'image.png' && imageFile.name.includes('.')
          ? imageFile.name
          : `pasted-image-${Date.now()}.${ext}`;

      const finalFile = new File([imageFile], fileName, { type: mimeType });
      setAttachmentFile(finalFile);
      toast.success('Image pasted from clipboard!');

      // Keep textarea focused so user can press Enter to send or add caption
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus({ preventScroll: true });
        }
      }, 50);
    }
  };

  // Global window paste listener when modal is open so Ctrl+V works everywhere inside chat
  useEffect(() => {
    if (isReadOnlyMode) return;

    const handleGlobalPaste = (e) => {
      // Don't intercept if typing in a different input elsewhere on page
      if (
        document.activeElement &&
        document.activeElement !== textareaRef.current &&
        (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')
      ) {
        return;
      }
      handlePasteImage(e);
    };

    window.addEventListener('paste', handleGlobalPaste);
    return () => {
      window.removeEventListener('paste', handleGlobalPaste);
    };
  }, [isReadOnlyMode]);

  const handleToggleReplyAccessInHeader = async () => {
    if (!request.employeeId) return;
    const newStatus = !employeeReplyAccess;
    setEmployeeReplyAccess(newStatus);
    if (onReplyAccessToggled) onReplyAccessToggled(request.employeeId, newStatus);

    try {
      const res = await toggleEmployeeReplyAccess(request.employeeId, newStatus);
      if (res && res.success) {
        toast.success(`Reply access for ${chatPartnerName} turned ${newStatus ? 'ON' : 'OFF'}`);
        if (onStatusUpdated) onStatusUpdated();
      } else {
        setEmployeeReplyAccess(!newStatus);
        if (onReplyAccessToggled) onReplyAccessToggled(request.employeeId, !newStatus);
        toast.error(res?.message || 'Failed to update reply access');
      }
    } catch (err) {
      setEmployeeReplyAccess(!newStatus);
      if (onReplyAccessToggled) onReplyAccessToggled(request.employeeId, !newStatus);
      console.error(err);
      toast.error('Failed to update reply access');
    }
  };

  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);
  const nextCursorRef = useRef(null);
  const isPrependingRef = useRef(false);
  const isNearBottomRef = useRef(true);
  const chatContainerRef = useRef(null);

  const scrollToBottom = (smooth = true) => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto'
      });
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    }
  };

  const fetchInitialThread = async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      const res = await getRequestCommunications(
        request._id || request.id,
        currentUserRole,
        {
          employeeId: request.employeeId,
          employeeName: request.employeeName,
          requestIds: request.allRequestIds?.join(','),
          limit: 30
        }
      );
      if (res && res.success) {
        const sorted = (res.data || []).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        setCommunications(sorted);
        setHasMore(Boolean(res.hasMore));
        nextCursorRef.current = res.nextCursor || (sorted.length > 0 ? sorted[0].createdAt : null);

        // WhatsApp scroll to bottom on initial load
        setTimeout(() => {
          scrollToBottom(false);
        }, 50);
      }
    } catch (err) {
      console.error('Failed to load chat thread:', err);
      toast.error('Could not load chat messages.');
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const loadOlderMessages = async () => {
    if (loadingOlder || !hasMore || !nextCursorRef.current) return;
    const container = chatContainerRef.current;
    if (!container) return;

    // Capture geometry before prepending older messages
    const prevScrollHeight = container.scrollHeight;
    const prevScrollTop = container.scrollTop;

    setLoadingOlder(true);
    isPrependingRef.current = true;

    try {
      const res = await getRequestCommunications(
        request._id || request.id,
        currentUserRole,
        {
          employeeId: request.employeeId,
          employeeName: request.employeeName,
          requestIds: request.allRequestIds?.join(','),
          limit: 30,
          before: nextCursorRef.current
        }
      );

      if (res && res.success) {
        const olderBatch = (res.data || []).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        if (olderBatch.length > 0) {
          setCommunications((prev) => {
            const existingIds = new Set(prev.map((c) => String(c._id || c.id)));
            const uniqueOlder = olderBatch.filter((c) => !existingIds.has(String(c._id || c.id)));
            return [...uniqueOlder, ...prev];
          });
        }
        setHasMore(Boolean(res.hasMore));
        nextCursorRef.current = res.nextCursor || (olderBatch.length > 0 ? olderBatch[0].createdAt : null);

        // Reverse scroll anchoring: maintain exact position without scroll jumping
        requestAnimationFrame(() => {
          if (container) {
            const newScrollHeight = container.scrollHeight;
            container.scrollTop = (newScrollHeight - prevScrollHeight) + prevScrollTop;
          }
          setTimeout(() => {
            isPrependingRef.current = false;
          }, 100);
        });
      } else {
        setHasMore(false);
        isPrependingRef.current = false;
      }
    } catch (err) {
      console.error('Failed to load older messages:', err);
      isPrependingRef.current = false;
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleScroll = (e) => {
    const container = e.currentTarget;
    if (!container) return;
    const { scrollTop, scrollHeight, clientHeight } = container;

    // Check if user is near bottom
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
    const nearBottom = distanceFromBottom < 120;
    isNearBottomRef.current = nearBottom;
    setShowScrollBottomBtn(!nearBottom);

    // Trigger loading older messages when scrolled near top
    if (scrollTop < 80 && hasMore && !loadingOlder && !loading) {
      loadOlderMessages();
    }
  };

  const threadIdentity = `${request?._id || request?.id || ''}_${request?.employeeId || ''}`;
  const currentThreadKeyRef = useRef('');

  useEffect(() => {
    if (!request || !threadIdentity || threadIdentity === '_') return;
    const isNewThread = currentThreadKeyRef.current !== threadIdentity;
    currentThreadKeyRef.current = threadIdentity;

    if (isNewThread) {
      setSelectedCommIds([]);
      setMessageText('');
      setAttachmentFile(null);
      setHasMore(false);
      nextCursorRef.current = null;
      fetchInitialThread(true);
    }
  }, [threadIdentity]);

  // Connect to permanent Socket.IO and listen for real-time thread updates
  useEffect(() => {
    if (!request || !threadIdentity || threadIdentity === '_') return;

    const adminObj = JSON.parse(localStorage.getItem('adminInfo') || '{}');
    const storedEmpId = localStorage.getItem('lastEmployeeId');
    const resolvedUserId = isAdmin
      ? (adminObj.id || adminObj._id || 'admin123')
      : String(authUser?._id || authUser?.id || storedEmpId || request.employeeId || '');

    // Ensure connection is established
    chatWebSocketService.connect({
      userId: resolvedUserId,
      role: currentUserRole || 'Admin',
      name: currentUserName || 'Admin'
    });

    const currentReqId = request._id || request.id;
    chatWebSocketService.joinThread(currentReqId, request.employeeId);
    setWsStatus(chatWebSocketService.getStatus());

    // Mark existing messages as seen
    const allIds = (request.allRequestIds && request.allRequestIds.length > 0)
      ? request.allRequestIds
      : [currentReqId];
    chatWebSocketService.markSeen(
      currentReqId,
      currentUserRole,
      resolvedUserId,
      currentUserName,
      allIds,
      request.employeeId,
      request.employeeName
    );
    window.dispatchEvent(new Event('refreshBadgeCounts'));

    // Subscribe to live Socket.IO events
    const unsubscribe = chatWebSocketService.subscribe((event) => {
      if (event.type === 'status_change') {
        setWsStatus(event.status);
      } else if (event.type === 'new_message') {
        const incoming = event.communication;
        if (!incoming) return;

        const incReqId = String(incoming.requestId || event.requestId || '');
        const currentIdStr = String(currentReqId);
        const allReqIds = (request.allRequestIds || []).map(String);

        // 1. Direct request ID match
        const matchesRequestId = Boolean(incReqId && (incReqId === currentIdStr || allReqIds.includes(incReqId)));

        const sName = (incoming.sender?.name || incoming.senderName || '').toLowerCase().trim();
        const sId = String(incoming.sender?.userId || incoming.senderId || '').trim();

        let belongsToThisModal = false;

        if (isEmployee) {
          // In Employee view:
          // A message MUST strictly involve THIS logged-in employee (either sent by me or received by me)
          const myId = String(resolvedUserId || '').trim();
          const myName = (currentUserName || authUser?.name || '').toLowerCase().trim();

          const isSenderMe = (myId && sId === myId) || (myName && sName === myName);
          const isRecipientMe = (incoming.recipients || []).some(r => {
            const rId = String(r.userId || r.id || '').trim();
            const rName = (r.name || '').toLowerCase().trim();
            return (myId && rId === myId) || (myName && rName === myName);
          });

          // If the message does NOT involve this employee at all, reject immediately!
          if (!isSenderMe && !isRecipientMe) {
            return;
          }

          // If it involves this employee, it belongs to this modal if:
          // 1. The requestId matches this request or any of its consolidated IDs, OR
          // 2. This is a newly created thread ('new'), OR
          // 3. This is the employee's consolidated management chat thread (request.isEmployeeThread)
          belongsToThisModal = matchesRequestId || currentIdStr === 'new' || Boolean(request.isEmployeeThread);
        } else {
          // In Admin / Subadmin view:
          // Admin is viewing a specific employee's conversation (targetEmpId / targetEmpName).
          // The message MUST strictly involve THAT target employee!
          const targetEmpName = (request.employeeName || '').toLowerCase().trim();
          const targetEmpId = String(request.employeeId || '').trim();

          const isSenderTargetEmp = (targetEmpId && sId === targetEmpId) || (targetEmpName && sName === targetEmpName);
          const isRecipientTargetEmp = (incoming.recipients || []).some(r => {
            const rId = String(r.userId || r.id || '').trim();
            const rName = (r.name || '').toLowerCase().trim();
            return (targetEmpId && rId === targetEmpId) || (targetEmpName && rName === targetEmpName);
          });

          // If the message does NOT involve the employee whose chat is open, reject immediately!
          if (!isSenderTargetEmp && !isRecipientTargetEmp) {
            return;
          }

          belongsToThisModal = matchesRequestId || currentIdStr === 'new' || Boolean(request.isEmployeeThread);
        }

        if (belongsToThisModal) {
          setCommunications((prev) => {
            const incomingId = String(incoming._id || incoming.id || '');
            const exists = prev.some((c) => String(c._id || c.id) === incomingId);
            if (exists) return prev;
            return [...prev, incoming];
          });

          const sRole = (incoming.sender?.role || incoming.senderRole || '').toLowerCase();
          const uRole = (currentUserRole || '').toLowerCase();
          const isSenderMgmt = sRole === 'admin' || sRole === 'subadmin';
          const isUserMgmt = uRole === 'admin' || uRole === 'subadmin';

          // Auto scroll to bottom if sender is current user or user is currently near bottom
          if (isUserMgmt === isSenderMgmt || isNearBottomRef.current) {
            setTimeout(() => scrollToBottom(true), 50);
          }

          // Mark as seen if message received from the opposite party
          if (isUserMgmt !== isSenderMgmt) {
            chatWebSocketService.markSeen(
              incReqId || currentReqId,
              currentUserRole,
              resolvedUserId,
              currentUserName,
              request.allRequestIds && request.allRequestIds.length > 0 ? request.allRequestIds : [incReqId || currentReqId],
              request.employeeId || incoming.sender?.userId || incoming.senderId,
              request.employeeName || incoming.sender?.name || incoming.senderName
            );
          }
        }
      } else if (event.type === 'messages_seen') {
        const eventReqIds = (event.requestIds || (event.requestId ? [event.requestId] : [])).map(String);
        const currentIdStr = String(currentReqId);
        const allReqIds = (request.allRequestIds || []).map(String);
        const eventEmpId = String(event.targetEmployeeId || event.employeeId || '').trim();
        const thisEmpId = String(request.employeeId || resolvedUserId || '').trim();

        const matchesThisThread =
          eventReqIds.length === 0 ||
          eventReqIds.some((id) => id === currentIdStr || allReqIds.includes(id)) ||
          currentIdStr === 'new' ||
          Boolean(request.isEmployeeThread) ||
          Boolean(eventEmpId && thisEmpId && eventEmpId === thisEmpId);

        if (matchesThisThread) {
          const seenBy = (event.seenBy || '').toLowerCase();

          setCommunications((prev) =>
            prev.map((c) => {
              const commSenderRole = (c.sender?.role || c.senderRole || '').toLowerCase();
              const isCommMgmt = commSenderRole === 'admin' || commSenderRole === 'subadmin';

              if (seenBy === 'admin') {
                // Admin viewed Employee's messages -> update messages sent by employee
                return !isCommMgmt ? { ...c, seen: true } : c;
              } else if (seenBy === 'employee') {
                // Employee viewed Admin's messages -> update messages sent by management
                return isCommMgmt ? { ...c, seen: true } : c;
              } else {
                // Fallback: update opposite party's viewed messages
                return isEmployee ? (!isCommMgmt ? { ...c, seen: true } : c) : (isCommMgmt ? { ...c, seen: true } : c);
              }
            })
          );
        }
      } else if (event.type === 'messages_deleted') {
        const delReqId = String(event.requestId || '');
        const currentIdStr = String(currentReqId);
        const allReqIds = (request.allRequestIds || []).map(String);
        const matchesThisThread = delReqId === currentIdStr || allReqIds.includes(delReqId) || currentIdStr === 'new' || Boolean(request.isEmployeeThread);

        if (matchesThisThread) {
          const idsToDelete = (event.communicationIds || []).map(String);
          if (idsToDelete.includes("all")) {
            setCommunications([]);
          } else {
            setCommunications((prev) => prev.filter((c) => !idsToDelete.includes(String(c._id || c.id))));
          }
          if (onStatusUpdated) onStatusUpdated();
        }
      }
    });

    return () => {
      unsubscribe();
      chatWebSocketService.leaveThread();
    };
  }, [threadIdentity, currentUserRole, currentUserName, authUser]);

  // Send message executor: Socket.IO primary with seamless HTTP fallback
  const performSendMessage = async (turnOnReply = false) => {
    if (!messageText.trim() && !attachmentFile) return;

    const trimmedMsg = messageText.trim();
    const reqId = request._id || request.id;
    setSending(true);

    // If Admin chose to turn reply access ON:
    if (turnOnReply && request.employeeId) {
      setEmployeeReplyAccess(true);
      if (onReplyAccessToggled) onReplyAccessToggled(request.employeeId, true);
      try {
        const toggleRes = await toggleEmployeeReplyAccess(request.employeeId, true);
        if (toggleRes && toggleRes.success) {
          toast.success(`Reply access for ${chatPartnerName} turned ON`);
          if (onStatusUpdated) onStatusUpdated();
        } else {
          console.warn('Failed to update reply access to ON:', toggleRes);
        }
      } catch (err) {
        console.error('Error enabling reply access:', err);
      }
    }

    let sentViaWs = false;

    // 1. Try sending over Socket.IO first if connected and no file attachment
    if (!attachmentFile && chatWebSocketService.isConnected()) {
      try {
        const wsRes = await chatWebSocketService.sendMessage({
          requestId: reqId,
          message: trimmedMsg,
          senderRole: currentUserRole || 'Admin',
          senderName: currentUserName || 'Admin',
          targetEmployeeId: request.employeeId,
          targetEmployeeName: request.employeeName
        }, 3500);

        if (wsRes && wsRes.communication) {
          sentViaWs = true;
          console.log(`%c🚀 [WebSocket] Message sent successfully via WebSocket to: ${request.employeeName || 'recipient'}!`, 'color: #00a884; font-weight: bold; font-size: 13px;', wsRes.communication);
          setMessageText('');
          setAttachmentFile(null);
          if (fileInputRef.current) fileInputRef.current.value = '';

          // Optimistically append the acknowledged message
          setCommunications((prev) => {
            const exists = prev.some((c) => String(c._id || c.id) === String(wsRes.communication._id || wsRes.communication.id));
            if (exists) return prev;
            return [...prev, wsRes.communication];
          });

          if (onStatusUpdated) onStatusUpdated();
        }
      } catch (wsErr) {
        console.warn('[RequestChatModal] Socket send failed or timed out, falling back to HTTP:', wsErr);
        sentViaWs = false;
      }
    }

    // 2. HTTP Fallback (Preserving existing HTTP method for reliability or file attachments)
    if (!sentViaWs) {
      try {
        const formData = new FormData();
        formData.append('message', trimmedMsg);
        formData.append('senderRole', currentUserRole || 'Admin');
        formData.append('senderName', currentUserName || 'Admin');
        if (request.employeeId) formData.append('targetEmployeeId', request.employeeId);
        if (request.employeeName) formData.append('targetEmployeeName', request.employeeName);
        if (attachmentFile) formData.append('attachment', attachmentFile);

        const res = await sendCommunication(reqId, formData);
        if (res.success) {
          setMessageText('');
          setAttachmentFile(null);
          if (fileInputRef.current) fileInputRef.current.value = '';
          if (res.data) {
            setCommunications((prev) => {
              const incomingId = String(res.data._id || res.data.id || '');
              const exists = prev.some((c) => String(c._id || c.id) === incomingId);
              if (exists) return prev;
              return [...prev, res.data];
            });
          }
          if (onStatusUpdated) onStatusUpdated();
        } else {
          toast.error(res.message || 'Failed to send message');
        }
      } catch (err) {
        console.error('Error sending message:', err);
        toast.error(err.response?.data?.message || 'Failed to send message');
      }
    }

    setSending(false);
    setTimeout(() => {
      scrollToBottom(true);
      if (!isReadOnlyMode && textareaRef.current) {
        textareaRef.current.focus({ preventScroll: true });
      }
    }, 50);
  };

  // Send message button or Enter key trigger
  const handleSendMessage = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!messageText.trim() && !attachmentFile) {
      toast.error('Please enter a message');
      return;
    }

    // If Admin is messaging an employee and their reply access is currently OFF:
    if (isAdmin && !employeeReplyAccess && request.employeeId) {
      setShowReplyAccessModal(true);
      return;
    }

    // If reply access is already ON (or user is not admin), send directly without popup
    performSendMessage(false);
  };

  // Selection handlers for Admin
  const toggleSelectComm = (commId) => {
    setSelectedCommIds((prev) =>
      prev.includes(commId) ? prev.filter((id) => id !== commId) : [...prev, commId]
    );
  };

  const allCommIds = communications.map((c) => c._id || c.id).filter(Boolean);
  const isAllSelected = allCommIds.length > 0 && allCommIds.every((id) => selectedCommIds.includes(id));

  const handleSelectAll = () => {
    if (isAllSelected) {
      setSelectedCommIds([]);
    } else {
      setSelectedCommIds([...allCommIds]);
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedCommIds.length === 0) return;

    const confirmed = await confirm({
      title: 'Delete Selected Messages',
      message: `Are you sure you want to delete ${selectedCommIds.length} selected message(s)? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      type: 'danger',
    });
    if (!confirmed) return;

    const idsToDelete = [...selectedCommIds];
    const previousComms = [...communications];

    // Optimistically remove immediately so messages disappear suddenly without refresh or waiting
    setCommunications((prev) => prev.filter((c) => !idsToDelete.includes(c._id || c.id)));
    setSelectedCommIds([]);

    // Send real-time delete via WebSocket immediately to opposite party
    if (chatWebSocketService.isConnected()) {
      chatWebSocketService.deleteMessages({
        requestId: request._id || request.id,
        communicationIds: idsToDelete,
        employeeId: request.employeeId,
        employeeName: request.employeeName
      });
    }

    try {
      setDeleting(true);
      const res = await deleteCommunications(request._id || request.id, idsToDelete, {
        employeeId: request.employeeId,
        employeeName: request.employeeName
      });
      if (res.success) {
        toast.success(res.message || 'Message(s) deleted');
        if (onStatusUpdated) onStatusUpdated();
      } else {
        // Rollback on failure
        setCommunications(previousComms);
        toast.error(res.message || 'Failed to delete messages');
      }
    } catch (err) {
      console.error('Error deleting messages:', err);
      setCommunications(previousComms);
      toast.error(err.response?.data?.message || 'Failed to delete messages');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteSingle = async (commId) => {
    const confirmed = await confirm({
      title: 'Delete Message',
      message: 'Are you sure you want to delete this message? This action cannot be undone.',
      confirmText: 'Delete',
      cancelText: 'Cancel',
      type: 'danger',
    });
    if (!confirmed) return;

    const previousComms = [...communications];

    // Optimistically remove immediately so message disappears suddenly without refresh or waiting
    setCommunications((prev) => prev.filter((c) => (c._id || c.id) !== commId));
    setSelectedCommIds((prev) => prev.filter((id) => id !== commId));

    // Send real-time delete via WebSocket immediately to opposite party
    if (chatWebSocketService.isConnected()) {
      chatWebSocketService.deleteMessages({
        requestId: request._id || request.id,
        communicationIds: [commId],
        employeeId: request.employeeId,
        employeeName: request.employeeName
      });
    }

    try {
      setDeleting(true);
      const res = await deleteCommunications(request._id || request.id, [commId], {
        employeeId: request.employeeId,
        employeeName: request.employeeName
      });
      if (res.success) {
        toast.success('Message deleted');
        if (onStatusUpdated) onStatusUpdated();
      } else {
        setCommunications(previousComms);
        toast.error(res.message || 'Failed to delete message');
      }
    } catch (err) {
      console.error('Error deleting message:', err);
      setCommunications(previousComms);
      toast.error('Failed to delete message');
    } finally {
      setDeleting(false);
    }
  };

  const avatarInitial = (chatPartnerName || 'U').charAt(0).toUpperCase();

  const chatContent = (
    <div
      onPaste={handlePasteImage}
      className={`bg-[#ffffff] flex flex-col relative z-10 overflow-hidden select-none ${inline
        ? 'w-full h-full'
        : 'rounded-2xl shadow-2xl w-full max-w-[1000px] h-[92vh] max-h-[820px] border border-[#d1d7db] animate-toast-in'
      }`}>
      {/* ── WhatsApp Header Bar (#f0f2f5) ── */}
      <div className="px-4 py-3 bg-[#f0f2f5] border-b border-[#e9edef] flex items-center justify-between gap-3 flex-shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 rounded-full hover:bg-[#e9edef] active:bg-[#d1d7db] text-[#54656f] -ml-1 transition-colors cursor-pointer"
              title="Back to conversation list"
            >
              <Icon name="arrow_back" size={20} />
            </button>
          )}

          {/* WhatsApp Contact Avatar */}
          <div className="relative flex-shrink-0">
            {isEmployee ? (
              <div className="w-10 h-10 rounded-full bg-[#00a884] text-white flex items-center justify-center font-bold shadow-xs">
                <Icon name="admin_panel_settings" size={22} className="text-white" />
              </div>
            ) : request.employeePhoto ? (
              <img
                src={request.employeePhoto}
                alt={chatPartnerName}
                className="w-10 h-10 rounded-full object-cover border border-[#d1d7db] shadow-xs"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#128c7e] text-white flex items-center justify-center font-bold text-base shadow-xs">
                {avatarInitial}
              </div>
            )}

            {/* Online status indicator dot */}
            <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${wsStatus === 'connected' ? 'bg-[#00a884]' : 'bg-[#8696a0]'
              }`} />
          </div>

          {/* Contact Name & WhatsApp Online Status */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-semibold text-[#111b21] text-[15px] truncate leading-tight">
                {chatPartnerName}
              </h3>
              {isAdmin && request.employeeId && (
                <button
                  type="button"
                  onClick={handleToggleReplyAccessInHeader}
                  title={`Click to turn ${employeeReplyAccess ? 'OFF' : 'ON'} reply access for ${chatPartnerName}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer shadow-2xs select-none ${employeeReplyAccess
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                      : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200 hover:text-slate-700'
                    }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${employeeReplyAccess ? 'bg-emerald-500 ring-2 ring-emerald-200' : 'bg-slate-400'}`} />
                  <Icon name="reply" size={13} className={employeeReplyAccess ? 'text-emerald-600' : 'text-slate-400'} />
                  <span>Reply Access: {employeeReplyAccess ? 'ON' : 'OFF'}</span>
                </button>
              )}
              <span className="bg-[#e9edef] text-[#54656f] text-[10px] font-semibold px-2 py-0.5 rounded-full">
                {isEmployee ? 'Official' : (request.requestType || 'Employee')}
              </span>
            </div>
            <p className="text-[12px] mt-0.5 leading-tight truncate">
              {wsStatus === 'connected' ? (
                <span className="text-[#00a884] font-medium flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00a884] animate-pulse"></span>
                  online
                </span>
              ) : wsStatus === 'connecting' ? (
                <span className="text-[#8696a0]">connecting...</span>
              ) : (
                <span className="text-[#8696a0]">offline (HTTP Fallback)</span>
              )}
            </p>
          </div>
        </div>

        {/* Right Header WhatsApp-Style Action Icons */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {/* Admin Select & Bulk Delete Controls */}
          {isAdmin && communications.length > 0 && (
            <div className="flex items-center gap-2 mr-1">
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white rounded-lg border border-[#d1d7db] text-[#111b21] font-semibold text-xs cursor-pointer hover:bg-[#f5f6f6] transition-colors shadow-2xs select-none">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={handleSelectAll}
                  className="w-3.5 h-3.5 accent-[#00a884] rounded cursor-pointer"
                />
                <span>Select All</span>
              </label>

              {selectedCommIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  disabled={deleting}
                  className="px-2.5 py-1 bg-[#ea4335] text-white font-bold text-xs rounded-lg hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-xs flex items-center gap-1 disabled:opacity-50"
                >
                  {deleting ? (
                    <span className="animate-spin material-symbols-outlined text-[14px]">sync</span>
                  ) : (
                    <Icon name="delete" size={14} />
                  )}
                  <span>Delete ({selectedCommIds.length})</span>
                </button>
              )}
            </div>
          )}

          {/* Close / Deselect Button */}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title={inline ? "Close conversation" : "Close chat"}
              className="w-9 h-9 rounded-full hover:bg-[#e9edef] active:bg-[#d1d7db] flex items-center justify-center text-[#54656f] hover:text-[#111b21] transition-colors cursor-pointer"
            >
              <Icon name="close" size={20} />
            </button>
          )}
        </div>
      </div>

      {/* ── WhatsApp Chat Canvas (Authentic Doodle Background) ── */}
      <div
        ref={chatContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-2 custom-scrollbar select-text"
        style={{
          backgroundColor: '#efeae2',
          backgroundImage: `radial-gradient(#d1d7db 1.2px, transparent 1.2px), radial-gradient(#d1d7db 1.2px, #efeae2 1.2px)`,
          backgroundSize: '24px 24px',
          backgroundPosition: '0 0, 12px 12px'
        }}
      >
        {/* Top Loading Spinner when scrolling up for older messages */}
        {loadingOlder && (
          <div className="flex justify-center py-2 select-none sticky top-0 z-10">
            <div className="flex items-center gap-2 bg-white/95 backdrop-blur-xs px-3.5 py-1.5 rounded-full shadow-sm text-xs font-semibold text-[#54656f] border border-[#e9edef]">
              <Icon name="progress_activity" size={15} className="animate-spin text-[#00a884]" />
              <span>Loading older messages...</span>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center h-full text-[#667781] space-y-2">
            <Icon name="progress_activity" size={32} className="animate-spin text-[#00a884]" />
            <p className="text-xs font-semibold">Loading messages...</p>
          </div>
        ) : communications.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center space-y-2">
            <div className="w-16 h-16 rounded-full bg-white/80 backdrop-blur-xs flex items-center justify-center shadow-xs text-[#00a884]">
              <Icon name="chat" size={32} />
            </div>
            <p className="text-sm font-bold text-[#111b21]">No messages yet</p>
            <p className="text-xs text-[#667781] max-w-[340px] px-4 leading-relaxed">
              Send a message below to start the conversation with {chatPartnerName}.
            </p>
          </div>
        ) : (
          communications.map((comm, idx) => {
            const senderName = comm.sender?.name || comm.senderName || 'User';
            const sRole = (comm.sender?.role || comm.senderRole || '').toLowerCase().trim();
            const sName = (comm.sender?.name || comm.senderName || '').toLowerCase().trim();
            const uRole = (currentUserRole || '').toLowerCase().trim();
            const uName = (currentUserName || '').toLowerCase().trim();

            const isManagementUser = uRole === 'admin' || uRole === 'subadmin';
            const isSenderManagement = sRole === 'admin' || sRole === 'subadmin';

            const sId = String(comm.sender?.userId || comm.senderId || '').trim();
            const myId = String(authUser?._id || authUser?.id || '').trim();

            const isMe = isManagementUser
              ? isSenderManagement
              : (uRole === 'employee'
                ? (!isSenderManagement && ((myId && sId && myId === sId) || (uName && sName ? uName === sName : true)))
                : (uRole && sRole ? uRole === sRole : false));

            const isSelected = selectedCommIds.includes(comm._id || comm.id);

            // Date separator check
            const prevComm = idx > 0 ? communications[idx - 1] : null;
            const currentDateLabel = getWhatsAppDateLabel(comm.createdAt);
            const prevDateLabel = prevComm ? getWhatsAppDateLabel(prevComm.createdAt) : null;
            const showDateSeparator = currentDateLabel && currentDateLabel !== prevDateLabel;

            return (
              <React.Fragment key={comm._id || idx}>
                {/* WhatsApp Floating Date Pill */}
                {showDateSeparator && (
                  <div className="flex justify-center my-3 select-none">
                    <span className="bg-[#ffffff] text-[#54656f] text-[11px] font-semibold px-3 py-1 rounded-lg shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] uppercase tracking-wide">
                      {currentDateLabel}
                    </span>
                  </div>
                )}

                {/* WhatsApp Message Bubble Row */}
                <div className={`group flex items-end gap-1.5 ${isMe ? 'justify-end' : 'justify-start'}`}>
                  {/* Admin Checkbox for bulk deletion */}
                  {isAdmin && (comm._id || comm.id) && (
                    <div className={`pb-2 select-none ${isMe ? 'order-first' : 'order-last'}`}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectComm(comm._id || comm.id)}
                        className="w-4 h-4 accent-[#00a884] rounded cursor-pointer opacity-40 group-hover:opacity-100 transition-opacity"
                        title="Select message"
                      />
                    </div>
                  )}

                  {/* Delete single icon on hover */}
                  {isAdmin && (comm._id || comm.id) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSingle(comm._id || comm.id)}
                      title="Delete message"
                      className={`p-1 text-[#667781] hover:text-[#ea4335] rounded-full hover:bg-white/60 transition-all opacity-0 group-hover:opacity-100 cursor-pointer mb-2 ${isMe ? 'order-first' : 'order-last'
                        }`}
                    >
                      <Icon name="delete" size={15} />
                    </button>
                  )}

                  {/* Authentic WhatsApp Bubble */}
                  <div
                    className={`relative max-w-[85%] sm:max-w-[70%] px-3.5 pt-2 pb-2 rounded-2xl shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] transition-all ${isSelected ? 'ring-2 ring-[#ea4335]' : ''
                      } ${isMe
                        ? 'bg-[#d9fdd3] text-[#111b21] rounded-tr-[2px]' // WhatsApp Sent Bubble
                        : 'bg-[#ffffff] text-[#111b21] rounded-tl-[2px]' // WhatsApp Received Bubble
                      }`}
                  >
                    {/* Received message sender name (WhatsApp style colored name) */}
                    {!isMe && (
                      <div className="text-[12.5px] font-bold text-[#008069] mb-1 select-none flex items-center justify-between gap-2">
                        <span>{senderName}</span>
                        <span className="text-[9.5px] font-semibold text-[#8696a0] uppercase">
                          {comm.sender?.role || comm.senderRole || ''}
                        </span>
                      </div>
                    )}

                    {/* Message Content */}
                    {comm.message && comm.message.trim() && (
                      <p className="text-[14.2px] leading-[19px] whitespace-pre-wrap select-text break-words">
                        {renderMessageWithLinks(comm.message)}
                      </p>
                    )}

                    {/* Attachments (WhatsApp style cards) */}
                    {comm.attachments && comm.attachments.length > 0 && (
                      <div className="mt-2 space-y-1.5">
                        {comm.attachments.map((att, aIdx) => (
                          <div key={aIdx}>
                            {isImage(att) ? (
                              <a
                                href={resolveFileUrl(att)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block rounded-lg overflow-hidden border border-black/5 hover:opacity-95 transition-opacity"
                              >
                                <img
                                  src={resolveFileUrl(att)}
                                  alt="Attachment"
                                  className="max-h-56 max-w-full rounded-lg object-cover"
                                />
                              </a>
                            ) : (
                              <a
                                href={resolveFileUrl(att)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-2.5 p-2.5 rounded-lg bg-black/5 hover:bg-black/10 text-xs font-semibold text-[#111b21] transition-colors"
                              >
                                <div className="w-8 h-8 rounded-lg bg-[#00a884] text-white flex items-center justify-center flex-shrink-0">
                                  <Icon name="description" size={18} />
                                </div>
                                <span className="truncate flex-1">{getFilename(att)}</span>
                                <Icon name="download" size={16} className="text-[#54656f]" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* WhatsApp Time & Blue Double-Checkmark Footer */}
                    <div className="flex items-center justify-end gap-1 mt-1 -mb-0.5 ml-4 select-none float-right">
                      <span className="text-[11px] text-[#667781] leading-none">
                        {formatWhatsAppTime(comm.createdAt)}
                      </span>

                      {isMe && (
                        comm.seen ? (
                          <span title="Read / Seen">
                            <Icon name="done_all" size={16} className="text-[#53bdeb] -mr-0.5" />
                          </span>
                        ) : (
                          <span title="Delivered">
                            <Icon name="done_all" size={16} className="text-[#8696a0] -mr-0.5" />
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* WhatsApp Floating Scroll-to-Bottom Button */}
      {showScrollBottomBtn && !loading && (
        <button
          type="button"
          onClick={() => scrollToBottom(true)}
          title="Scroll to bottom"
          className="absolute bottom-20 right-6 z-20 w-10 h-10 rounded-full bg-white text-[#54656f] hover:text-[#111b21] shadow-lg border border-[#e9edef] flex items-center justify-center hover:bg-[#f5f6f6] active:scale-95 transition-all cursor-pointer"
        >
          <Icon name="keyboard_arrow_down" size={24} />
        </button>
      )}

      {/* ── WhatsApp Bottom Input Bar (#f0f2f5) ── */}
      {!isReadOnlyMode ? (
        <form onSubmit={handleSendMessage} className="p-2.5 sm:px-4 sm:py-3 bg-[#f0f2f5] border-t border-[#e9edef] flex-shrink-0">
          {/* Attachment preview chip/card if a file or image is selected/pasted */}
          {attachmentFile && (
            <div className="mb-2.5 p-2 bg-white border border-[#d1d7db] rounded-xl flex items-center justify-between gap-3 text-xs text-[#111b21] shadow-2xs animate-fade-in">
              <div className="flex items-center gap-3 min-w-0">
                {attachmentPreview ? (
                  <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-[#d1d7db] flex-shrink-0 bg-slate-100 shadow-2xs">
                    <img
                      src={attachmentPreview}
                      alt="Pasted preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-[#00a884]/10 text-[#00a884] flex items-center justify-center flex-shrink-0">
                    <Icon name="attach_file" size={20} />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-[13px] text-[#111b21] max-w-[260px] sm:max-w-[400px]">
                      {attachmentFile.name}
                    </span>
                    {attachmentPreview && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Image
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[#8696a0]">
                    {(attachmentFile.size / 1024).toFixed(1)} KB • Ready to send (Press Enter)
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAttachmentFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="p-1.5 rounded-full hover:bg-[#f0f2f5] text-[#8696a0] hover:text-[#ea4335] transition-colors cursor-pointer flex-shrink-0"
                title="Remove attachment"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          )}

          {/* Input & Action controls row */}
          <div className="flex items-center gap-2">
            {/* Paperclip attachment button */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  setAttachmentFile(e.target.files[0]);
                }
              }}
              className="hidden"
              id="whatsapp-chat-file"
            />
            <label
              htmlFor="whatsapp-chat-file"
              title="Attach file or photo"
              className="w-10 h-10 rounded-full hover:bg-[#e9edef] flex items-center justify-center text-[#54656f] hover:text-[#111b21] transition-colors cursor-pointer flex-shrink-0"
            >
              <Icon name="attach_file" size={22} />
            </label>

            {/* WhatsApp Pill Input Textarea */}
            <div className="flex-1 bg-white rounded-2xl px-4 py-2.5 flex items-center border border-white focus-within:border-white shadow-[0_1px_0.5px_rgba(11,20,26,0.08)] min-h-[42px] max-h-[136px]">
              <textarea
                ref={textareaRef}
                rows={1}
                value={messageText}
                onChange={(e) => {
                  setMessageText(e.target.value);
                  adjustTextareaHeight(e.target);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage(e);
                  }
                }}
                onPaste={handlePasteImage}
                placeholder={attachmentFile ? "Add a caption... (optional)" : "Type a message"}
                style={{
                  height: '24px',
                  minHeight: '24px',
                  maxHeight: '120px',
                  lineHeight: '20px',
                  overflowY: 'hidden',
                  scrollbarWidth: 'thin',
                  scrollbarColor: '#c1c1c1 transparent'
                }}
                className="w-full bg-transparent border-none outline-none text-[15px] text-[#111b21] placeholder:text-[#8696a0] resize-none leading-[20px]"
              />
            </div>

            {/* WhatsApp Circular Green Send Button */}
            <button
              type="submit"
              disabled={sending || (!messageText.trim() && !attachmentFile)}
              title="Send message (Enter)"
              className="w-10 h-10 rounded-full bg-[#00a884] hover:bg-[#008f6f] active:scale-95 text-white flex items-center justify-center shadow-[0_1px_1px_rgba(0,0,0,0.2)] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
            >
              {sending ? (
                <span className="animate-spin material-symbols-outlined text-[20px]">sync</span>
              ) : (
                <Icon name="send" size={20} className="ml-0.5" />
              )}
            </button>
          </div>
        </form>
      ) : (
        <div className="p-3.5 bg-[#f0f2f5] border-t border-[#e9edef] text-center text-xs text-[#54656f] font-semibold flex items-center justify-center gap-2 flex-shrink-0">
          <Icon name="visibility" size={18} className="text-[#00a884]" />
          <span>View Only Mode — Reply access is turned OFF by Admin</span>
        </div>
      )}
      {/* ── Reply Access Prompt Modal (When Admin sends while Reply Access is OFF) ── */}
      {showReplyAccessModal && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          {/* Backdrop with blur and fade */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-300"
            onClick={() => setShowReplyAccessModal(false)}
          />

          {/* Dialog Card with scale-in animation */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: '440px' }}
            className="relative z-10 bg-white rounded-2xl shadow-2xl overflow-hidden border border-outline-variant/30 p-6 flex flex-col gap-4 animate-scale-in max-h-[90vh] text-left select-none"
          >
            {/* Modal Header */}
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-700 flex items-center justify-center flex-shrink-0 border border-amber-300/40">
                <Icon name="reply" size={26} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-lg text-on-surface leading-snug">Reply Access is OFF</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    OFF
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Confirm reply permission for <strong>{chatPartnerName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReplyAccessModal(false)}
                className="w-8 h-8 rounded-full hover:bg-surface-container-low flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer -mr-2 -mt-2"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-3 text-sm text-on-surface-variant">
              <p className="leading-relaxed">
                Reply access for <strong>{chatPartnerName}</strong> is currently turned <strong>OFF</strong>.
              </p>

              <div className="p-3 bg-surface-container-low/70 border border-outline-variant/20 rounded-xl text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-on-surface">
                  <Icon name="info" size={16} className="text-[#00a884]" />
                  <span>Choose how to send this message:</span>
                </div>
                <p className="pl-5 text-on-surface-variant/90">
                  • <strong>Turn Reply ON & Send</strong>: Enables reply access so the employee can reply to you.
                </p>
                <p className="pl-5 text-on-surface-variant/90">
                  • <strong>Keep Reply OFF & Send</strong>: Delivers the message, but reply access stays OFF.
                </p>
              </div>
            </div>

            {/* Actions Footer */}
            <div className="space-y-2 pt-2 border-t border-outline-variant/10">
              <button
                type="button"
                onClick={() => {
                  setShowReplyAccessModal(false);
                  performSendMessage(true);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#00a884] hover:bg-[#008f6f] active:scale-[0.99] text-white font-bold text-sm shadow-md shadow-[#00a884]/25 flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Icon name="check_circle" size={18} />
                <span>Turn Reply ON & Send</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowReplyAccessModal(false);
                  performSendMessage(false);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-surface-container-low hover:bg-surface-container-high active:scale-[0.99] text-on-surface font-bold text-sm border border-outline-variant/30 flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Icon name="send" size={18} />
                <span>Keep Reply OFF & Send</span>
              </button>

              <button
                type="button"
                onClick={() => setShowReplyAccessModal(false)}
                className="w-full py-1 text-xs font-semibold text-on-surface-variant/60 hover:text-on-surface cursor-pointer transition-colors text-center"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );

  if (inline) {
    return chatContent;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full h-full max-w-[1050px] max-h-[850px] flex items-center justify-center">
        {chatContent}
      </div>
    </div>
  );
}
