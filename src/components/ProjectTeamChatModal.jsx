import React, { useState, useEffect, useRef, useMemo } from 'react';
import Icon from './Icon';
import { useToast } from '../context/ToastContext';
import { useConfirmation } from '../context/ConfirmationContext';
import chatWebSocketService from '../api/chatWebSocketService';
import {
  getProjectTeamMembers,
  getProjectChatMessages,
  sendProjectChatMessage,
  markProjectChatSeen,
  resolveAttachmentUrl,
  deleteProjectChatMessage
} from '../api/projectChatService';

// Pleasant WhatsApp-style incoming message chime
const playWhatsAppTone = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(850, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1250, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  } catch (e) {
    // Autoplay policy handled gracefully
  }
};

// Format timestamp in IST (e.g. 02:31 pm)
const formatWhatsAppTime = (dateObj = new Date()) => {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata'
  });
};

// URL and email detection with clickable links
const renderMessageTextWithLinks = (text) => {
  if (!text) return null;
  const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = urlRegex.exec(text)) !== null) {
    const rawMatch = match[0];
    const matchStart = match.index;

    if (matchStart > lastIndex) {
      parts.push(text.slice(lastIndex, matchStart));
    }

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

// Avatar colors palette
const avatarColors = [
  'bg-emerald-600',
  'bg-indigo-600',
  'bg-teal-600',
  'bg-blue-600',
  'bg-purple-600',
  'bg-rose-600',
  'bg-amber-600',
  'bg-cyan-600'
];

const getAvatarColor = (name = '') => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % avatarColors.length;
  return avatarColors[index];
};

const getInitials = (name = 'User') => {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export default function ProjectTeamChatModal({
  project,
  currentUser,
  onClose,
  initialRecipient = null,
  initialThreadId = null
}) {
  const toast = useToast();
  const confirm = useConfirmation();
  const isAdmin = currentUser?.role?.toLowerCase() === 'admin' || currentUser?.role?.toLowerCase() === 'subadmin';
  const currentUserName = currentUser?.fullName || currentUser?.name || 'You';
  const currentUserId = String(currentUser?._id || currentUser?.id || currentUser?.userId || '');
  const projId = String(project?._id || project?.id || '');

  // Dynamic state loaded from DB
  const [teamMembers, setTeamMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [threads, setThreads] = useState({});
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [deletingMessages, setDeletingMessages] = useState(false);
  const [selectedMsgIds, setSelectedMsgIds] = useState([]);

  // Active chat selection
  const [activeChatId, setActiveChatId] = useState(initialThreadId || 'group_main');

  // Auto-switch to initial recipient or thread if specified (e.g. from Push Notification click)
  useEffect(() => {
    if (initialRecipient && teamMembers.length > 0) {
      const cleanTarget = String(initialRecipient).toLowerCase().trim();
      const matched = teamMembers.find(
        (m) =>
          String(m.id || '').toLowerCase() === cleanTarget ||
          String(m.name || '').toLowerCase().trim() === cleanTarget
      );
      if (matched) {
        setActiveChatId(matched.id);
      }
    } else if (initialThreadId) {
      setActiveChatId(initialThreadId);
    }
  }, [initialRecipient, initialThreadId, teamMembers]);

  // Reset selected message IDs when switching chat threads
  useEffect(() => {
    setSelectedMsgIds([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = '24px';
      textareaRef.current.style.overflowY = 'hidden';
    }
  }, [activeChatId]);

  // WebSocket Live Status & Typing
  const [wsStatus, setWsStatus] = useState(chatWebSocketService.getStatus());
  const [remoteTyping, setRemoteTyping] = useState(null);

  // Sidebar Filter & Search: ONLY "all" and "unread"
  const [sidebarFilter, setSidebarFilter] = useState('all'); // 'all' | 'unread'
  const [sidebarSearch, setSidebarSearch] = useState('');

  // Search inside current chat messages
  const [isChatSearchOpen, setIsChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');

  // Quick Emoji Picker Bar toggle
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Lightbox for image preview
  const [previewImage, setPreviewImage] = useState(null);

  // Message input state
  const [inputText, setInputText] = useState('');
  const [attachment, setAttachment] = useState(null); // { file, name, size, type, previewUrl }

  const fileInputRef = useRef(null);
  const photoInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const chatContainerRef = useRef(null);
  const textareaRef = useRef(null);
  const broadcastChannelRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  // Scroll to bottom helper
  const scrollToBottom = (smooth = false) => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'end' });
    }
  };

  // WhatsApp-style auto-resize textarea: starts at 1-line (24px), grows up to 120px (~5 lines), then enables smooth scroll
  const adjustTextareaHeight = (target) => {
    const el = target || textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const scrollHeight = el.scrollHeight;
    const minHeight = 24; // 1-line compact height
    const maxHeight = 120; // Maximum height limit before scrolling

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
  }, [inputText]);

  // ══════════════════════════════════════════════════════════════════════
  // 1. Fetch Dynamic Assigned Team Members from Database
  // ══════════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!projId) return;

    let isMounted = true;
    const fetchMembers = async () => {
      try {
        setLoadingMembers(true);
        const res = await getProjectTeamMembers(projId);
        if (isMounted && res.success && Array.isArray(res.members)) {
          // 1. Defensively split any multiple developer names (e.g. "zubair, sridhar") into single developers
          const rawList = [];
          res.members.forEach((m) => {
            const splitNames = String(m.name || '')
              .split(/,|\/|&|\band\b/)
              .map((s) => s.trim())
              .filter(Boolean);

            if (splitNames.length > 1) {
              splitNames.forEach((singleName) => {
                rawList.push({
                  ...m,
                  id: `emp_${singleName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
                  name: singleName
                });
              });
            } else {
              rawList.push(m);
            }
          });

          // 2. Strictly filter and deduplicate: no duplicates, no multi-developer strings, exclude self
          const memberMap = new Map();
          rawList.forEach((m) => {
            const cleanName = (m.name || '').trim();
            const cleanId = String(m.id || '').trim();

            // CRITICAL: Reject any entry that still contains multiple names
            if (!cleanName || cleanName.includes(',') || cleanName.includes('/') || cleanName.includes('&')) {
              return;
            }

            // Exclude inactive or relieved members
            if (m.status === 'Inactive' || m.status === 'Relieved') {
              return;
            }

            // Exclude current logged in user
            const isMe =
              (cleanId && cleanId.toLowerCase() === currentUserId.toLowerCase()) ||
              cleanName.toLowerCase() === currentUserName.toLowerCase();
            if (isMe) return;

            const key = cleanId || cleanName.toLowerCase();
            if (!memberMap.has(key)) {
              memberMap.set(key, {
                ...m,
                id: cleanId || key,
                name: cleanName
              });
            }
          });

          const others = Array.from(memberMap.values());
          setTeamMembers(others);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Failed to load project team members:', err);
          const errorMsg =
            err.response?.data?.message ||
            'Failed to load project team members from server.';
          toast.error(errorMsg);
          // If access denied for non-assigned employee, close modal
          if (err.response?.status === 403) {
            setTimeout(() => onClose?.(), 2000);
          }
        }
      } finally {
        if (isMounted) setLoadingMembers(false);
      }
    };

    fetchMembers();

    return () => {
      isMounted = false;
    };
  }, [projId, currentUserId, currentUserName]);

  // Main Project Team Group Object
  const groupChat = useMemo(() => ({
    id: 'group_main',
    isGroup: true,
    name: `${project?.name || 'Project'} Team`,
    subtitle: `${teamMembers.length + 1} team member${teamMembers.length === 0 ? '' : 's'}`,
    participants: [currentUserName, ...teamMembers.map((m) => m.name)],
    avatarColor: 'bg-[#00a884]'
  }), [project?.name, teamMembers, currentUserName]);

  // Find active chat target
  const activeChat = useMemo(() => {
    if (activeChatId === 'group_main') return groupChat;
    return teamMembers.find((m) => m.id === activeChatId) || groupChat;
  }, [activeChatId, groupChat, teamMembers]);

  // If activeChatId is not found in valid teamMembers and not group_main, reset to group_main
  useEffect(() => {
    if (activeChatId !== 'group_main' && teamMembers.length > 0) {
      const exists = teamMembers.some((m) => m.id === activeChatId);
      if (!exists) {
        setActiveChatId('group_main');
      }
    }
  }, [teamMembers, activeChatId]);

  // Helper to compute canonical thread ID for 1-on-1 direct messages
  const getThreadIdForChat = (targetId) => {
    if (!targetId || targetId === 'group_main') return 'group_main';
    if (currentUserId && targetId) {
      return `dm_${[String(currentUserId), String(targetId)].sort().join('_')}`;
    }
    return targetId;
  };

  const effectiveThreadId = useMemo(() => {
    return getThreadIdForChat(activeChatId);
  }, [activeChatId, currentUserId]);

  // ══════════════════════════════════════════════════════════════════════
  // 2. Fetch All Project Messages from Database to Populate Sidebar & Active Chat
  // ══════════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!projId) return;

    let isMounted = true;
    const fetchAllMessages = async () => {
      try {
        setLoadingMessages(true);
        // Load all messages for this project across all threads
        const res = await getProjectChatMessages(projId, 'all');
        if (isMounted && res.success && Array.isArray(res.messages)) {
          const mapped = res.messages.map((m) => ({
            id: m.id,
            projectId: m.projectId,
            threadId: m.threadId || 'group_main',
            senderName: m.senderName,
            senderRole: m.senderRole,
            senderId: m.senderId,
            recipientId: m.recipientId,
            recipientName: m.recipientName,
            isMe:
              m.senderName === currentUserName ||
              (m.senderId && String(m.senderId) === currentUserId),
            text: m.text || '',
            image: m.image ? resolveAttachmentUrl(m.image) : null,
            caption: m.caption || '',
            document: m.document
              ? {
                  ...m.document,
                  url: resolveAttachmentUrl(m.document.url)
                }
              : null,
            time: m.createdAt ? formatWhatsAppTime(m.createdAt) : (m.time || ''),
            createdAt: m.createdAt,
            seenBy: m.seenBy || []
          }));

          // Index messages into their respective thread keys for instant retrieval
          const newThreads = {};
          mapped.forEach((msg) => {
            const keys = new Set();
            if (msg.threadId === 'group_main') {
              keys.add('group_main');
            } else {
              // Direct message: only index if user is sender or recipient (or admin)
              const userMatchesSender =
                msg.isMe ||
                (msg.senderId && String(msg.senderId) === currentUserId) ||
                (msg.senderName && msg.senderName.toLowerCase().trim() === currentUserName.toLowerCase().trim());
              const userMatchesRecipient =
                (msg.recipientId && String(msg.recipientId) === currentUserId) ||
                (msg.recipientName && msg.recipientName.toLowerCase().trim() === currentUserName.toLowerCase().trim());

              if (!isAdmin && !userMatchesSender && !userMatchesRecipient) {
                // Drop messages between two third parties!
                return;
              }

              if (msg.threadId) keys.add(msg.threadId);
              if (msg.isMe) {
                if (msg.recipientId) keys.add(String(msg.recipientId));
                if (msg.recipientName) keys.add(String(msg.recipientName).toLowerCase().trim());
              } else {
                if (msg.senderId) keys.add(String(msg.senderId));
                if (msg.senderName) keys.add(String(msg.senderName).toLowerCase().trim());
              }
            }
            keys.forEach((k) => {
              if (!newThreads[k]) newThreads[k] = [];
              newThreads[k].push(msg);
            });
          });

          setThreads(newThreads);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Failed to load project messages:', err);
        }
      } finally {
        if (isMounted) {
          setLoadingMessages(false);
          setTimeout(() => scrollToBottom(false), 50);
        }
      }
    };

    fetchAllMessages();

    return () => {
      isMounted = false;
    };
  }, [projId, currentUserName, currentUserId]);

  // ══════════════════════════════════════════════════════════════════════
  // 3. WebSocket Real-Time Listener
  // ══════════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!projId) return;

    chatWebSocketService.connect({
      userId: currentUserId,
      role: currentUser?.role || 'Employee',
      name: currentUserName
    });

    chatWebSocketService.joinProjectChat(projId);
    setWsStatus(chatWebSocketService.getStatus());

    // BroadcastChannel fallback for instant multi-tab sync on localhost
    const bcName = `project_chat_live_${projId}`;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        broadcastChannelRef.current = new BroadcastChannel(bcName);
        broadcastChannelRef.current.onmessage = (event) => {
          if (event.data?.type === 'project_chat_message') {
            handleIncomingRealtimeMessage(event.data);
          } else if (event.data?.type === 'project_chat_typing') {
            if (event.data.senderName !== currentUserName) {
              setRemoteTyping(event.data.isTyping ? event.data.senderName : null);
            }
          } else if (event.data?.type === 'project_messages_deleted') {
            const idsToDelete = (event.data.messageIds || []).map(String);
            setThreads((prev) => {
              const next = { ...prev };
              Object.keys(next).forEach((key) => {
                next[key] = (next[key] || []).filter((m) => !idsToDelete.includes(String(m.id)));
              });
              return next;
            });
            setSelectedMsgIds((prev) => prev.filter((id) => !idsToDelete.includes(id)));
          } else if (event.data?.type === 'user_presence_change') {
            const { userId, name, online } = event.data;
            setTeamMembers((prev) =>
              prev.map((m) => {
                const idMatches = userId && (String(m.id) === String(userId) || String(m._id) === String(userId));
                const nameMatches = name && m.name && m.name.toLowerCase().trim() === String(name).toLowerCase().trim();
                if (idMatches || nameMatches) {
                  return { ...m, online: Boolean(online) };
                }
                return m;
              })
            );
          }
        };
      } catch (err) {
        console.warn('BroadcastChannel not supported:', err);
      }
    }

    const handleIncomingRealtimeMessage = (msg) => {
      if (!msg) return;
      if (String(msg.projectId) !== String(projId)) return;

      const isFromMe =
        msg.senderName === currentUserName ||
        (msg.senderId && String(msg.senderId) === currentUserId);

      // Relevance check: must be a group message, sent by me, or addressed to me (or admin)
      const isGroup =
        !msg.threadId ||
        msg.threadId === 'group_main' ||
        (!msg.recipientId && !msg.recipientName);

      const isForMe =
        isGroup ||
        isFromMe ||
        (msg.recipientId && String(msg.recipientId) === currentUserId) ||
        (msg.recipientName && String(msg.recipientName).toLowerCase().trim() === currentUserName.toLowerCase().trim()) ||
        isAdmin;

      if (!isForMe) {
        // Drop third-party direct messages completely!
        return;
      }

      const formatted = {
        id: msg.id,
        senderName: msg.senderName,
        senderRole: msg.senderRole,
        senderId: msg.senderId,
        isMe: isFromMe,
        text: msg.text || '',
        image: msg.image ? resolveAttachmentUrl(msg.image) : null,
        caption: msg.caption || '',
        document: msg.document
          ? {
              ...msg.document,
              url: resolveAttachmentUrl(msg.document.url)
            }
          : null,
        time: msg.createdAt ? formatWhatsAppTime(msg.createdAt) : (msg.time || formatWhatsAppTime(new Date())),
        seenBy: msg.seenBy || []
      };

      // Determine all matching thread keys
      const keysToUpdate = new Set();
      if (msg.threadId === 'group_main') {
        keysToUpdate.add('group_main');
      } else {
        if (msg.threadId) keysToUpdate.add(msg.threadId);
        if (isFromMe) {
          if (msg.recipientId) keysToUpdate.add(String(msg.recipientId));
          if (msg.recipientName) keysToUpdate.add(String(msg.recipientName).toLowerCase().trim());
        } else {
          if (msg.senderId) keysToUpdate.add(String(msg.senderId));
          if (msg.senderName) keysToUpdate.add(String(msg.senderName).toLowerCase().trim());
        }
      }

      setThreads((prev) => {
        const next = { ...prev };
        keysToUpdate.forEach((key) => {
          const list = next[key] || [];

          // 1. If real message already exists by ID, do nothing
          if (list.some((m) => m.id === formatted.id)) return;

          // 2. If it's from me, replace any matching optimistic temp message
          let replaced = false;
          const updated = list.map((m) => {
            const isTempMatch =
              (msg.clientTempId && m.id === msg.clientTempId) ||
              (isFromMe && m.id && String(m.id).startsWith('msg_temp_') && m.text === formatted.text);
            if (isTempMatch && !replaced) {
              replaced = true;
              return formatted;
            }
            return m;
          });

          if (replaced) {
            next[key] = updated;
          } else {
            next[key] = [...list, formatted];
          }
        });
        return next;
      });

      if (!isFromMe) {
        playWhatsAppTone();
        toast.info(`📩 New message from ${msg.senderName}`);

        // If currently viewing this chat, immediately mark as seen
        if (msg.threadId === effectiveThreadId || keysToUpdate.has(activeChatId)) {
          markProjectChatSeen(projId, effectiveThreadId).catch(() => {});
          chatWebSocketService.markProjectChatSeen({
            projectId: projId,
            threadId: effectiveThreadId,
            userId: currentUserId,
            name: currentUserName
          });
        }
      }

      setTimeout(() => scrollToBottom(), 50);
    };

    const unsubscribe = chatWebSocketService.subscribe((event) => {
      if (event.type === 'status_change') {
        setWsStatus(event.status);
      } else if (event.type === 'project_chat_message') {
        handleIncomingRealtimeMessage(event);
      } else if (event.type === 'user_presence_change') {
        const { userId, name, online } = event;
        setTeamMembers((prev) =>
          prev.map((m) => {
            const idMatches = userId && (String(m.id) === String(userId) || String(m._id) === String(userId));
            const nameMatches = name && m.name && m.name.toLowerCase().trim() === String(name).toLowerCase().trim();
            if (idMatches || nameMatches) {
              return { ...m, online: Boolean(online) };
            }
            return m;
          })
        );
      } else if (event.type === 'project_chat_typing') {
        if (event.senderName !== currentUserName && String(event.projectId) === String(projId)) {
          setRemoteTyping(event.isTyping ? event.senderName : null);
        }
      } else if (event.type === 'project_messages_deleted') {
        const idsToDelete = (event.messageIds || []).map(String);
        setThreads((prev) => {
          const next = { ...prev };
          Object.keys(next).forEach((key) => {
            next[key] = (next[key] || []).filter((m) => !idsToDelete.includes(String(m.id)));
          });
          return next;
        });
        setSelectedMsgIds((prev) => prev.filter((id) => !idsToDelete.includes(id)));
      } else if (event.type === 'project_chat_seen') {
        const seenUserId = String(event.seenByUserId || '');
        const seenUserName = String(event.seenByName || '').toLowerCase();

        // Update all my sent messages to reflect seen by the recipient (triggers blue ticks!)
        setThreads((prev) => {
          const next = { ...prev };
          Object.keys(next).forEach((key) => {
            next[key] = (next[key] || []).map((msg) => {
              if (msg.isMe) {
                const existing = msg.seenBy || [];
                const alreadyRecorded = existing.some(
                  (s) =>
                    (s.userId && String(s.userId) === seenUserId) ||
                    (s.name && s.name.toLowerCase() === seenUserName)
                );
                if (!alreadyRecorded) {
                  return {
                    ...msg,
                    seenBy: [
                      ...existing,
                      { userId: event.seenByUserId, name: event.seenByName, seenAt: event.seenAt }
                    ]
                  };
                }
              }
              return msg;
            });
          });
          return next;
        });
      }
    });

    return () => {
      chatWebSocketService.leaveProjectChat();
      unsubscribe();
      if (broadcastChannelRef.current) {
        broadcastChannelRef.current.close();
        broadcastChannelRef.current = null;
      }
    };
  }, [projId, currentUserId, currentUserName, currentUser?.role]);

  // Helper to retrieve thread messages for a contact
  const getThreadMessagesForContact = (contact) => {
    if (!contact) return [];
    if (contact.id === 'group_main' || contact.isGroup) {
      return threads['group_main'] || [];
    }
    const cId = String(contact.id || '');
    const cName = String(contact.name || '').toLowerCase().trim();
    const canonicalDmId = getThreadIdForChat(contact.id);

    // 1. Direct key match
    if (threads[canonicalDmId] && threads[canonicalDmId].length > 0) {
      return threads[canonicalDmId];
    }
    if (cId && threads[cId] && threads[cId].length > 0) {
      return threads[cId];
    }
    if (cName && threads[cName] && threads[cName].length > 0) {
      return threads[cName];
    }

    // 2. Scan all messages in all threads for matches with this contact
    const allMsgs = Object.values(threads).flat();
    const matches = allMsgs.filter((msg) => {
      if (!msg || msg.threadId === 'group_main') return false;
      const sId = String(msg.senderId || '');
      const sName = String(msg.senderName || '').toLowerCase().trim();
      const rId = String(msg.recipientId || '');
      const rName = String(msg.recipientName || '').toLowerCase().trim();

      const senderMatches = (cId && sId === cId) || (cName && sName === cName);
      const recipientMatches = (cId && rId === cId) || (cName && rName === cName);

      // In a 1-on-1 chat with `contact`:
      // One participant is the contact, and the other participant MUST be the current user (unless admin)
      const isMeSender =
        msg.isMe ||
        (currentUserId && sId === currentUserId) ||
        (currentUserName && sName === currentUserName.toLowerCase().trim());
      const isMeRecipient =
        (currentUserId && rId === currentUserId) ||
        (currentUserName && rName === currentUserName.toLowerCase().trim());

      if (isAdmin) {
        return senderMatches || recipientMatches;
      }
      return (senderMatches && isMeRecipient) || (recipientMatches && isMeSender);
    });

    const seen = new Set();
    const deduped = [];
    for (const m of matches) {
      if (m.id && seen.has(m.id)) continue;
      if (m.id) seen.add(m.id);
      deduped.push(m);
    }
    return deduped.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
  };

  // Helper to count unread messages for a given contact / thread
  const getUnreadCountForChat = (contactId) => {
    const contact = contactId === 'group_main' ? groupChat : teamMembers.find((m) => m.id === contactId);
    const msgs = contact ? getThreadMessagesForContact(contact) : (threads[contactId] || []);
    return msgs.filter((m) => {
      if (m.isMe) return false;
      // If it's a 1-on-1 direct message, only count if current user is the recipient (or admin)
      if (m.threadId !== 'group_main') {
        const isMeRecipient =
          (currentUserId && String(m.recipientId || '') === String(currentUserId)) ||
          (currentUserName && String(m.recipientName || '').toLowerCase().trim() === currentUserName.toLowerCase().trim());
        if (!isMeRecipient && !isAdmin) return false;
      }
      const seenByMe = (m.seenBy || []).some(
        (s) =>
          (s.userId && String(s.userId) === String(currentUserId)) ||
          (s.name && s.name.toLowerCase().trim() === currentUserName.toLowerCase().trim())
      );
      return !seenByMe;
    }).length;
  };

  // Current messages in active thread (strictly deduplicated so no message renders twice)
  const currentMessages = useMemo(() => {
    let rawList = [];
    if (activeChatId === 'group_main') {
      rawList = threads['group_main'] || [];
    } else {
      const activeContact = teamMembers.find((m) => m.id === activeChatId);
      rawList = activeContact
        ? getThreadMessagesForContact(activeContact)
        : (threads[activeChatId] || threads[effectiveThreadId] || []);
    }
    const seen = new Set();
    const unique = [];
    for (const m of rawList) {
      const idKey = m.id ? String(m.id) : null;
      if (idKey && seen.has(idKey)) continue;
      if (idKey) seen.add(idKey);
      unique.push(m);
    }
    return unique;
  }, [threads, activeChatId, effectiveThreadId, teamMembers]);

  // Mark unseen messages in active thread as seen automatically
  useEffect(() => {
    if (!projId || !currentMessages.length) return;

    const hasUnread = currentMessages.some((m) => {
      if (m.isMe) return false;
      const seenByMe = (m.seenBy || []).some(
        (s) =>
          (s.userId && String(s.userId) === String(currentUserId)) ||
          (s.name && s.name.toLowerCase().trim() === currentUserName.toLowerCase().trim())
      );
      return !seenByMe;
    });

    if (hasUnread) {
      markProjectChatSeen(projId, effectiveThreadId).catch(() => {});
      chatWebSocketService.markProjectChatSeen({
        projectId: projId,
        threadId: effectiveThreadId,
        userId: currentUserId,
        name: currentUserName
      });

      // Optimistically update local thread to avoid repeated triggers
      setThreads((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((key) => {
          next[key] = next[key].map((m) => {
            if (!m.isMe && (m.threadId === effectiveThreadId || activeChatId === m.senderId || activeChatId === m.recipientId)) {
              const currentSeen = m.seenBy || [];
              const alreadySeen = currentSeen.some(
                (s) =>
                  (s.userId && String(s.userId) === String(currentUserId)) ||
                  (s.name && s.name.toLowerCase().trim() === currentUserName.toLowerCase().trim())
              );
              if (!alreadySeen) {
                return {
                  ...m,
                  seenBy: [
                    ...currentSeen,
                    { userId: currentUserId, name: currentUserName, seenAt: new Date().toISOString() }
                  ]
                };
              }
            }
            return m;
          });
        });
        return next;
      });
    }
  }, [projId, activeChatId, effectiveThreadId, currentMessages, currentUserId, currentUserName]);

  // Automatically scroll down to the last message whenever user clicks a contact or messages change
  useEffect(() => {
    scrollToBottom(false);
    const t1 = setTimeout(() => scrollToBottom(false), 30);
    const t2 = setTimeout(() => scrollToBottom(false), 120);
    const t3 = setTimeout(() => scrollToBottom(true), 300);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [activeChatId, currentMessages.length]);

  // Filtered contacts in sidebar: ONLY All and Unread, sorted by recency and unread priority
  const filteredContacts = useMemo(() => {
    let result = [];

    if (sidebarFilter === 'all') {
      result = [groupChat, ...teamMembers];
    } else if (sidebarFilter === 'unread') {
      result = [groupChat, ...teamMembers].filter((contact) => getUnreadCountForChat(contact.id) > 0);
    }

    if (sidebarSearch.trim()) {
      const q = sidebarSearch.toLowerCase();
      result = result.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          (item.designation && item.designation.toLowerCase().includes(q))
      );
    }

    // Sort: unread first, or by latest message timestamp (WhatsApp standard)
    return result.sort((a, b) => {
      const unreadA = getUnreadCountForChat(a.id);
      const unreadB = getUnreadCountForChat(b.id);
      if (unreadA > 0 && unreadB === 0) return -1;
      if (unreadB > 0 && unreadA === 0) return 1;

      const msgsA = getThreadMessagesForContact(a);
      const msgsB = getThreadMessagesForContact(b);
      const timeA = msgsA[msgsA.length - 1]?.createdAt ? new Date(msgsA[msgsA.length - 1].createdAt).getTime() : 0;
      const timeB = msgsB[msgsB.length - 1]?.createdAt ? new Date(msgsB[msgsB.length - 1].createdAt).getTime() : 0;
      return timeB - timeA;
    });
  }, [groupChat, teamMembers, sidebarFilter, sidebarSearch, threads, currentUserId, currentUserName]);

  // Filter messages in chat search
  const visibleMessages = useMemo(() => {
    if (!chatSearchQuery.trim()) return currentMessages;
    const q = chatSearchQuery.toLowerCase();
    return currentMessages.filter(
      (m) =>
        (m.text && m.text.toLowerCase().includes(q)) ||
        (m.caption && m.caption.toLowerCase().includes(q)) ||
        (m.document && m.document.name.toLowerCase().includes(q)) ||
        (m.senderName && m.senderName.toLowerCase().includes(q))
    );
  }, [currentMessages, chatSearchQuery]);

  // Admin can delete any message. Employee can ONLY delete their own messages.
  const canDeleteMessage = (msg) => {
    if (!msg || !msg.id) return false;
    if (isAdmin) return true;
    return Boolean(msg.isMe);
  };

  const selectableMessages = useMemo(() => {
    return visibleMessages.filter(canDeleteMessage);
  }, [visibleMessages, isAdmin]);

  const selectableMsgIds = useMemo(() => {
    return selectableMessages.map((m) => String(m.id)).filter(Boolean);
  }, [selectableMessages]);

  const isAllSelected =
    selectableMsgIds.length > 0 &&
    selectableMsgIds.every((id) => selectedMsgIds.includes(id));

  const handleSelectAll = () => {
    if (isAllSelected) {
      setSelectedMsgIds([]);
    } else {
      setSelectedMsgIds([...selectableMsgIds]);
    }
  };

  const toggleSelectMsg = (msgId) => {
    const sId = String(msgId);
    if (!selectableMsgIds.includes(sId)) return;
    setSelectedMsgIds((prev) =>
      prev.includes(sId) ? prev.filter((id) => id !== sId) : [...prev, sId]
    );
  };

  const handleDeleteSingle = async (msgId) => {
    const sId = String(msgId);
    const targetMsg = visibleMessages.find((m) => String(m.id) === sId);
    if (!targetMsg || !canDeleteMessage(targetMsg)) return;

    let confirmed = false;
    if (confirm) {
      confirmed = await confirm({
        title: 'Delete Message',
        message: 'Are you sure you want to delete this message? This action cannot be undone.',
        confirmText: 'Delete',
        cancelText: 'Cancel',
        type: 'danger'
      });
    } else {
      confirmed = window.confirm('Are you sure you want to delete this message?');
    }
    if (!confirmed) return;

    const previousThreads = { ...threads };

    // Optimistically remove from state immediately
    setThreads((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((key) => {
        next[key] = (next[key] || []).filter((m) => String(m.id) !== sId);
      });
      return next;
    });
    setSelectedMsgIds((prev) => prev.filter((id) => id !== sId));

    // Send real-time delete via WebSocket immediately
    if (chatWebSocketService.isConnected()) {
      chatWebSocketService.deleteProjectMessages({
        projectId: projId,
        messageIds: [sId],
        userId: currentUserId,
        name: currentUserName
      });
    }

    // BroadcastChannel sync across tabs
    if (broadcastChannelRef.current) {
      try {
        broadcastChannelRef.current.postMessage({
          type: 'project_messages_deleted',
          projectId: projId,
          messageIds: [sId]
        });
      } catch (e) {}
    }

    try {
      setDeletingMessages(true);
      const res = await deleteProjectChatMessage(projId, [sId]);
      if (res.success) {
        toast.success('Message deleted');
      } else {
        setThreads(previousThreads);
        toast.error(res.message || 'Failed to delete message');
      }
    } catch (err) {
      console.error('Failed to delete message:', err);
      setThreads(previousThreads);
      toast.error(err.response?.data?.message || 'Failed to delete message');
    } finally {
      setDeletingMessages(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedMsgIds.length === 0) return;

    let confirmed = false;
    if (confirm) {
      confirmed = await confirm({
        title: 'Delete Selected Messages',
        message: `Are you sure you want to delete ${selectedMsgIds.length} message(s)? This action cannot be undone.`,
        confirmText: 'Delete',
        cancelText: 'Cancel',
        type: 'danger'
      });
    } else {
      confirmed = window.confirm(`Are you sure you want to delete ${selectedMsgIds.length} message(s)?`);
    }
    if (!confirmed) return;

    const idsToDelete = [...selectedMsgIds];
    const previousThreads = { ...threads };

    // Optimistically remove from state immediately
    setThreads((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((key) => {
        next[key] = (next[key] || []).filter((m) => !idsToDelete.includes(String(m.id)));
      });
      return next;
    });
    setSelectedMsgIds([]);

    // Send real-time delete via WebSocket immediately
    if (chatWebSocketService.isConnected()) {
      chatWebSocketService.deleteProjectMessages({
        projectId: projId,
        messageIds: idsToDelete,
        userId: currentUserId,
        name: currentUserName
      });
    }

    // BroadcastChannel sync across tabs
    if (broadcastChannelRef.current) {
      try {
        broadcastChannelRef.current.postMessage({
          type: 'project_messages_deleted',
          projectId: projId,
          messageIds: idsToDelete
        });
      } catch (e) {}
    }

    try {
      setDeletingMessages(true);
      const res = await deleteProjectChatMessage(projId, idsToDelete);
      if (res.success) {
        toast.success(res.message || `${idsToDelete.length} message(s) deleted`);
      } else {
        setThreads(previousThreads);
        toast.error(res.message || 'Failed to delete messages');
      }
    } catch (err) {
      console.error('Failed to delete messages:', err);
      setThreads(previousThreads);
      toast.error(err.response?.data?.message || 'Failed to delete messages');
    } finally {
      setDeletingMessages(false);
    }
  };

  // Handle Photo selection
  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file (PNG, JPG, WEBP, etc.)');
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setAttachment({
      file,
      name: file.name,
      size: `${(file.size / 1024).toFixed(1)} KB`,
      type: 'image',
      previewUrl
    });

    e.target.value = '';
  };

  // Handle Document/File selection
  const handleDocumentSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const sizeMb = file.size / (1024 * 1024);
    const sizeStr = sizeMb >= 1 ? `${sizeMb.toFixed(1)} MB` : `${(file.size / 1024).toFixed(1)} KB`;

    setAttachment({
      file,
      name: file.name,
      size: sizeStr,
      type: 'document'
    });

    e.target.value = '';
  };

  // Handle Ctrl+V / Clipboard image pasting into project chat
  const handlePasteImage = (e) => {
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

      const previewUrl = URL.createObjectURL(imageFile);
      const mimeType = imageFile.type || 'image/png';
      const ext = mimeType.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
      const fileName =
        imageFile.name && imageFile.name !== 'image.png' && imageFile.name.includes('.')
          ? imageFile.name
          : `pasted-image-${Date.now()}.${ext}`;

      const finalFile = new File([imageFile], fileName, { type: mimeType });
      setAttachment({
        file: finalFile,
        name: finalFile.name,
        size: `${(finalFile.size / 1024).toFixed(1)} KB`,
        type: 'image',
        previewUrl
      });
      toast.success('Image pasted from clipboard!');

      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus({ preventScroll: true });
        }
      }, 50);
    }
  };

  // Global paste handler while team chat modal is active
  useEffect(() => {
    const handleGlobalPaste = (e) => {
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
  }, []);

  // Broadcast typing indicator over WebSocket
  const handleInputChange = (e) => {
    setInputText(e.target.value);
    adjustTextareaHeight(e.target);

    chatWebSocketService.sendProjectTyping({
      projectId: projId,
      threadId: effectiveThreadId,
      isTyping: true,
      senderName: currentUserName
    });

    if (broadcastChannelRef.current) {
      broadcastChannelRef.current.postMessage({
        type: 'project_chat_typing',
        projectId: projId,
        threadId: effectiveThreadId,
        isTyping: true,
        senderName: currentUserName
      });
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      chatWebSocketService.sendProjectTyping({
        projectId: projId,
        threadId: effectiveThreadId,
        isTyping: false,
        senderName: currentUserName
      });
      if (broadcastChannelRef.current) {
        broadcastChannelRef.current.postMessage({
          type: 'project_chat_typing',
          projectId: projId,
          threadId: effectiveThreadId,
          isTyping: false,
          senderName: currentUserName
        });
      }
    }, 1500);
  };

  // ══════════════════════════════════════════════════════════════════════
  // 4. Send Message: Persist in MongoDB & Broadcast via WebSocket
  // ══════════════════════════════════════════════════════════════════════
  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    if ((!inputText.trim() && !attachment) || sendingMessage) return;

    const tempId = `msg_temp_${Date.now()}`;
    const textToSend = inputText.trim();
    const currentAttachment = attachment;
    const timeFormatted = formatWhatsAppTime(new Date());

    // 1. Optimistic UI update
    const optimisticMsg = {
      id: tempId,
      senderName: currentUserName,
      isMe: true,
      text: textToSend,
      time: timeFormatted,
      status: 'sending',
      seenBy: []
    };

    if (currentAttachment) {
      if (currentAttachment.type === 'image') {
        optimisticMsg.image = currentAttachment.previewUrl;
        optimisticMsg.caption = textToSend || currentAttachment.name;
        optimisticMsg.text = '';
      } else {
        optimisticMsg.document = {
          name: currentAttachment.name,
          size: currentAttachment.size,
          type: currentAttachment.name.split('.').pop()?.toLowerCase() || 'file'
        };
      }
    }

    setThreads((prev) => ({
      ...prev,
      [activeChatId]: [...(prev[activeChatId] || []), optimisticMsg],
      [effectiveThreadId]: [...(prev[effectiveThreadId] || []), optimisticMsg]
    }));

    setInputText('');
    setAttachment(null);
    setShowEmojiPicker(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = '24px';
      textareaRef.current.style.overflowY = 'hidden';
    }
    setTimeout(() => scrollToBottom(), 50);

    // 2. Persist to MongoDB via Backend API
    try {
      setSendingMessage(true);
      const formData = new FormData();
      formData.append('threadId', effectiveThreadId);
      formData.append('clientTempId', tempId);
      formData.append('message', textToSend);
      formData.append('caption', textToSend);
      formData.append('senderName', currentUserName);

      if (!activeChat.isGroup) {
        formData.append('recipientId', activeChat.id);
        formData.append('recipientName', activeChat.name);
      }

      if (currentAttachment?.file) {
        formData.append('attachment', currentAttachment.file);
      }

      const res = await sendProjectChatMessage(projId, formData);

      if (res.success && res.message) {
        const savedMsg = {
          id: res.message.id,
          clientTempId: tempId,
          senderName: res.message.senderName,
          senderRole: res.message.senderRole,
          senderId: res.message.senderId,
          isMe: true,
          text: res.message.text || '',
          image: res.message.image ? resolveAttachmentUrl(res.message.image) : null,
          caption: res.message.caption || '',
          document: res.message.document
            ? {
                ...res.message.document,
                url: resolveAttachmentUrl(res.message.document.url)
              }
            : null,
          time: (res.message?.createdAt ? formatWhatsAppTime(res.message.createdAt) : (res.message?.time || timeFormatted)),
          status: 'sent',
          seenBy: []
        };

        // Correlate confirmed DB record with optimistic message without duplication
        setThreads((prev) => {
          const next = { ...prev };
          [activeChatId, effectiveThreadId].forEach((key) => {
            const list = next[key] || [];
            const alreadyHasSaved = list.some((m) => m.id === savedMsg.id);
            if (alreadyHasSaved) {
              // Real-time WebSocket already inserted/replaced it, remove temp
              next[key] = list.filter((m) => m.id !== tempId);
            } else {
              let replaced = false;
              const mapped = list.map((m) => {
                if (m.id === tempId) {
                  replaced = true;
                  return savedMsg;
                }
                return m;
              });
              next[key] = replaced ? mapped : [...list, savedMsg];
            }
          });
          return next;
        });

        // Cross-tab broadcast for testing
        if (broadcastChannelRef.current) {
          broadcastChannelRef.current.postMessage({
            type: 'project_chat_message',
            projectId: projId,
            threadId: effectiveThreadId,
            clientTempId: tempId,
            ...savedMsg
          });
        }
      }
    } catch (err) {
      console.error('Error saving project chat message:', err);
      toast.error('Failed to send message to database');
    } finally {
      setSendingMessage(false);
      setTimeout(() => scrollToBottom(), 50);
    }
  };

  // Add emoji to input
  const addEmoji = (emoji) => {
    setInputText((prev) => prev + emoji);
    setTimeout(() => adjustTextareaHeight(), 10);
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  // Keyboard shortcut: Enter to send (Shift+Enter for new line)
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in select-none">
      {/* ── Main WhatsApp Window Container ── */}
      <div
        onPaste={handlePasteImage}
        className="bg-[#ffffff] rounded-2xl shadow-2xl w-full max-w-[1140px] h-[92vh] max-h-[840px] border border-[#d1d7db] flex flex-col overflow-hidden animate-toast-in relative"
      >
        {/* Top App Accent Banner */}
        <div className="h-1.5 bg-[#00a884] w-full flex-shrink-0" />

        {/* WhatsApp App Layout: Sidebar + Chat Canvas */}
        <div className="flex-1 flex overflow-hidden">
          {/* ══════════════════════════════════════════════════════════════
              LEFT SIDEBAR: Contacts & Project Team Members (Dynamic from DB)
             ══════════════════════════════════════════════════════════════ */}
          <div className="w-[320px] sm:w-[360px] md:w-[380px] bg-[#ffffff] border-r border-[#e9edef] flex flex-col flex-shrink-0">
            {/* Sidebar Header Bar */}
            <div className="px-4 py-3 bg-[#f0f2f5] border-b border-[#e9edef] flex items-center justify-between gap-2 flex-shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative flex-shrink-0">
                  <div className="w-10 h-10 rounded-full bg-[#00a884] text-white flex items-center justify-center font-bold text-sm shadow-xs ring-2 ring-white">
                    {getInitials(currentUserName)}
                  </div>
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#00a884] border-2 border-white" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-[#111b21] text-sm truncate leading-tight">
                    {currentUserName}
                  </h4>
                  <p className="text-[11px] text-[#54656f] truncate font-medium">
                    {currentUser?.designation || currentUser?.position || 'Assigned Member'}
                  </p>
                </div>
              </div>

              {/* Sidebar Header Actions */}
              <div className="flex items-center gap-1.5 text-[#54656f]">
                <div
                  className="px-2 py-0.5 rounded-full bg-[#25D366]/15 text-[#128C7E] font-bold text-[11px] border border-[#25D366]/30 truncate max-w-[110px]"
                  title={project?.name}
                >
                  {project?.name || 'Project'}
                </div>
              </div>
            </div>

            {/* Sidebar Search Bar */}
            <div className="p-2 bg-[#ffffff] border-b border-[#f0f2f5]">
              <div className="relative flex items-center bg-[#f0f2f5] rounded-lg px-3 py-1.5 focus-within:bg-[#ffffff] focus-within:ring-1 focus-within:ring-[#00a884] focus-within:shadow-2xs transition-all">
                <Icon name="search" size={18} className="text-[#54656f] mr-2 flex-shrink-0 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search team members or chats..."
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  className="w-full bg-transparent text-sm text-[#111b21] placeholder:text-[#8696a0] focus:outline-none"
                />
                {sidebarSearch && (
                  <button
                    type="button"
                    onClick={() => setSidebarSearch('')}
                    className="text-[#8696a0] hover:text-[#111b21] ml-1 cursor-pointer"
                  >
                    <Icon name="close" size={16} />
                  </button>
                )}
              </div>
            </div>

            {/* Filter Pills Bar: ONLY All and Unread */}
            <div className="px-3 py-2 bg-[#ffffff] flex items-center gap-1.5 border-b border-[#f0f2f5]">
              {[
                { id: 'all', label: 'All' },
                { id: 'unread', label: 'Unread' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSidebarFilter(tab.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    sidebarFilter === tab.id
                      ? 'bg-[#00a884] text-white shadow-xs'
                      : 'bg-[#f0f2f5] text-[#54656f] hover:bg-[#e9edef]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Team Members List (Loaded dynamically from DB) */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#f0f2f5] custom-scrollbar">
              {loadingMembers ? (
                <div className="p-6 text-center text-sm text-[#8696a0] flex flex-col items-center justify-center gap-2">
                  <div className="w-6 h-6 border-2 border-[#00a884] border-t-transparent rounded-full animate-spin" />
                  <p>Loading assigned team members...</p>
                </div>
              ) : filteredContacts.length > 0 ? (
                filteredContacts.map((contact) => {
                  const isSelected = activeChatId === contact.id;
                  const threadMessages = getThreadMessagesForContact(contact);
                  const lastMsg = threadMessages[threadMessages.length - 1];
                  const unreadCount = getUnreadCountForChat(contact.id);

                  return (
                    <div
                      key={contact.id}
                      onClick={() => setActiveChatId(contact.id)}
                      className={`px-3 py-3 flex items-center gap-3 transition-colors cursor-pointer group ${
                        isSelected
                          ? 'bg-[#f0f2f5] border-l-4 border-[#00a884]'
                          : 'hover:bg-[#f5f6f6]'
                      }`}
                    >
                      {/* Avatar with Error Fallback */}
                      <div className="relative flex-shrink-0">
                        {contact.isGroup ? (
                          <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-[#00a884] to-[#128c7e] text-white flex items-center justify-center font-bold shadow-xs">
                            <Icon name="groups" size={24} className="text-white" />
                          </div>
                        ) : (
                          <>
                            {contact.photo ? (
                              <img
                                src={resolveAttachmentUrl(contact.photo)}
                                alt={contact.name}
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                  if (e.currentTarget.nextSibling) {
                                    e.currentTarget.nextSibling.style.display = 'flex';
                                  }
                                }}
                                className="w-12 h-12 rounded-full object-cover border border-[#d1d7db] shadow-xs"
                              />
                            ) : null}
                            <div
                              className={`w-12 h-12 rounded-full ${contact.avatarColor || getAvatarColor(contact.name)} text-white items-center justify-center font-bold text-base shadow-xs ${contact.photo ? 'hidden' : 'flex'}`}
                            >
                              {contact.initials || getInitials(contact.name)}
                            </div>
                          </>
                        )}
                        {!contact.isGroup && (
                          <span
                            className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-white transition-colors ${
                              contact.online ? 'bg-[#00a884]' : 'bg-[#8696a0]'
                            }`}
                            title={contact.online ? 'Online' : 'Offline'}
                          />
                        )}
                      </div>

                      {/* Contact Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <h4 className="font-semibold text-sm text-[#111b21] truncate flex items-center gap-1.5">
                            <span className="truncate">{contact.name}</span>
                            {!contact.isGroup && !contact.online && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#f0f2f5] text-[#8696a0] font-medium border border-[#e9edef] flex-shrink-0">
                                offline
                              </span>
                            )}
                          </h4>
                          {lastMsg && (
                            <span
                              className={`text-[11px] whitespace-nowrap ${
                                unreadCount > 0 ? 'text-[#00a884] font-bold' : 'text-[#667781] font-medium'
                              }`}
                            >
                              {lastMsg.time}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <p className={`text-xs truncate ${unreadCount > 0 ? 'font-bold text-[#111b21]' : 'text-[#667781]'}`}>
                            {lastMsg ? (
                              <span className="inline-flex items-center gap-1">
                                {lastMsg.isMe && (
                                  <span
                                    className={`inline-flex items-center flex-shrink-0 ${
                                      lastMsg.seenBy &&
                                      lastMsg.seenBy.some(
                                        (s) => s.userId !== currentUserId && s.name !== currentUserName
                                      )
                                        ? 'text-[#53bdeb]'
                                        : 'text-[#8696a0]'
                                    }`}
                                  >
                                    <Icon name="done_all" size={14} />
                                  </span>
                                )}
                                <span>
                                  {lastMsg.isMe ? 'You: ' : ''}
                                  {lastMsg.document
                                    ? `📄 ${lastMsg.document.name}`
                                    : lastMsg.image
                                    ? '📷 Photo'
                                    : (lastMsg.caption || lastMsg.text)}
                                </span>
                              </span>
                            ) : (
                              <span className="italic opacity-80">{contact.designation || 'Tap to chat'}</span>
                            )}
                          </p>

                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {contact.isGroup && (
                              <span className="px-1.5 py-0.2 rounded bg-[#00a884]/10 text-[#00a884] text-[10px] font-bold uppercase">
                                Group
                              </span>
                            )}
                            {unreadCount > 0 && (
                              <span className="px-1.5 min-w-[20px] h-[20px] rounded-full bg-[#25d366] text-white font-extrabold text-[11px] flex items-center justify-center shadow-xs animate-pulse">
                                {unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-[#8696a0] text-sm">
                  <Icon name="person_off" size={32} className="mx-auto mb-2 opacity-50" />
                  <p>No assigned members found</p>
                </div>
              )}
            </div>

            {/* Bottom Teammates Counter */}
            <div className="p-2.5 bg-[#f0f2f5] border-t border-[#e9edef] text-center text-[11px] text-[#667781] font-medium flex items-center justify-center gap-1.5">
              <Icon name="group" size={14} className="text-[#00a884]" />
              <span>Project Team: {teamMembers.length + 1} Assigned Member{teamMembers.length === 0 ? '' : 's'}</span>
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════════════
              RIGHT PANEL: WhatsApp Chat Window & Dynamic Thread Messages
             ══════════════════════════════════════════════════════════════ */}
          <div className="flex-1 flex flex-col bg-[#efeae2] relative overflow-hidden select-text">
            {/* ── WhatsApp Header Bar ── */}
            <div className="px-4 py-3 bg-[#f0f2f5] border-b border-[#e9edef] flex items-center justify-between gap-3 flex-shrink-0 select-none">
              {/* Left: Contact Info */}
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative flex-shrink-0">
                  {activeChat.isGroup ? (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#00a884] to-[#128c7e] text-white flex items-center justify-center font-bold shadow-xs">
                      <Icon name="groups" size={22} className="text-white" />
                    </div>
                  ) : (
                    <>
                      {activeChat.photo ? (
                        <img
                          src={resolveAttachmentUrl(activeChat.photo)}
                          alt={activeChat.name}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            if (e.currentTarget.nextSibling) {
                              e.currentTarget.nextSibling.style.display = 'flex';
                            }
                          }}
                          className="w-10 h-10 rounded-full object-cover border border-[#d1d7db] shadow-xs"
                        />
                      ) : null}
                      <div
                        className={`w-10 h-10 rounded-full ${activeChat.avatarColor || getAvatarColor(activeChat.name)} text-white items-center justify-center font-bold text-sm shadow-xs ${activeChat.photo ? 'hidden' : 'flex'}`}
                      >
                        {activeChat.initials || getInitials(activeChat.name)}
                      </div>
                    </>
                  )}
                  {!activeChat.isGroup && (
                    <span
                      className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white transition-colors ${
                        activeChat.online ? 'bg-[#00a884]' : 'bg-[#8696a0]'
                      }`}
                      title={activeChat.online ? 'Online' : 'Offline'}
                    />
                  )}
                </div>

                <div className="min-w-0">
                  <h3 className="font-semibold text-[#111b21] text-[15px] truncate leading-tight flex items-center gap-1.5">
                    <span>{activeChat.name}</span>
                    {activeChat.isGroup && (
                      <span className="text-[10px] bg-[#00a884]/15 text-[#008069] font-bold px-2 py-0.5 rounded-full border border-[#00a884]/20">
                        Official Project Group
                      </span>
                    )}
                  </h3>
                  <p className="text-[12px] text-[#54656f] mt-0.5 leading-tight truncate">
                    {remoteTyping ? (
                      <span className="text-[#00a884] font-bold italic flex items-center gap-1 animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#00a884]" />
                        {remoteTyping} is typing...
                      </span>
                    ) : activeChat.isGroup ? (
                      <span>{activeChat.participants?.join(', ')}</span>
                    ) : activeChat.online ? (
                      <span className="text-[#00a884] font-medium flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#00a884] animate-pulse" />
                        online • {activeChat.designation || 'Developer'}
                      </span>
                    ) : (
                      <span className="text-[#8696a0] font-normal flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#8696a0]" />
                        offline • {activeChat.designation || 'Developer'}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {/* Right: Actions */}
              <div className="flex items-center gap-2 flex-shrink-0 text-[#54656f]">
                {/* Select All & Bulk Delete Controls (Admin on any; Employee on their own chat only) */}
                {selectableMsgIds.length > 0 && (
                  <div className="flex items-center gap-1.5 mr-1 select-none">
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-white rounded-lg border border-[#d1d7db] text-[#111b21] font-semibold text-xs cursor-pointer hover:bg-[#f5f6f6] shadow-2xs transition-colors">
                      <input
                        type="checkbox"
                        checked={isAllSelected}
                        onChange={handleSelectAll}
                        className="w-3.5 h-3.5 accent-[#00a884] rounded cursor-pointer"
                      />
                      <span>Select All</span>
                    </label>

                    {selectedMsgIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDeleteSelected}
                        disabled={deletingMessages}
                        className="px-2.5 py-1 bg-[#ea4335] text-white font-bold text-xs rounded-lg hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-xs flex items-center gap-1 disabled:opacity-50"
                        title="Delete selected messages"
                      >
                        {deletingMessages ? (
                          <span className="animate-spin material-symbols-outlined text-[13px]">sync</span>
                        ) : (
                          <Icon name="delete" size={14} />
                        )}
                        <span>Delete ({selectedMsgIds.length})</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Search In Chat */}
                <button
                  type="button"
                  onClick={() => {
                    setIsChatSearchOpen(!isChatSearchOpen);
                    if (isChatSearchOpen) setChatSearchQuery('');
                  }}
                  title="Search inside messages"
                  className={`p-2 rounded-full transition-colors cursor-pointer ${
                    isChatSearchOpen ? 'bg-[#00a884] text-white' : 'hover:bg-[#e9edef] active:bg-[#d1d7db]'
                  }`}
                >
                  <Icon name="search" size={19} />
                </button>

                {/* Project Status Pill */}
                <div className="hidden md:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#d1d7db] text-xs font-bold text-[#111b21]">
                  <span className="w-2 h-2 rounded-full bg-[#00a884]" />
                  <span>{project?.status || 'In Progress'}</span>
                </div>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={onClose}
                  title="Close WhatsApp Chat"
                  className="w-9 h-9 rounded-full hover:bg-[#e9edef] active:bg-[#d1d7db] flex items-center justify-center text-[#54656f] hover:text-[#111b21] transition-colors cursor-pointer ml-1"
                >
                  <Icon name="close" size={20} />
                </button>
              </div>
            </div>

            {/* In-Chat Search Bar (Dropdown) */}
            {isChatSearchOpen && (
              <div className="px-4 py-2 bg-[#f0f2f5] border-b border-[#e9edef] flex items-center gap-2 animate-fade-in select-none">
                <Icon name="search" size={18} className="text-[#54656f]" />
                <input
                  type="text"
                  placeholder="Search in this conversation..."
                  value={chatSearchQuery}
                  onChange={(e) => setChatSearchQuery(e.target.value)}
                  className="flex-1 bg-white border border-[#d1d7db] rounded-lg px-3 py-1.5 text-sm text-[#111b21] focus:outline-none focus:ring-1 focus:ring-[#00a884]"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsChatSearchOpen(false);
                    setChatSearchQuery('');
                  }}
                  className="p-1 rounded hover:bg-[#e9edef] text-[#54656f] cursor-pointer"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            )}

            {/* ── WhatsApp Chat Canvas with Doodle Wallpaper ── */}
            <div
              ref={chatContainerRef}
              className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3 custom-scrollbar select-text"
              style={{
                backgroundColor: '#efeae2',
                backgroundImage: `radial-gradient(#d1d7db 1.2px, transparent 1.2px), radial-gradient(#d1d7db 1.2px, #efeae2 1.2px)`,
                backgroundSize: '24px 24px',
                backgroundPosition: '0 0, 12px 12px'
              }}
            >
              {/* WhatsApp Date Chip */}
              <div className="flex justify-center select-none sticky top-1 z-10">
                <span className="bg-[#ffffff] text-[#54656f] text-[11px] font-bold px-3 py-1 rounded-lg shadow-xs border border-[#e9edef] uppercase tracking-wider">
                  TODAY
                </span>
              </div>

              {/* End-to-end security notice */}
              <div className="flex justify-center select-none my-1">
                <div className="max-w-[480px] bg-[#ffeecd] border border-[#f3d289] rounded-lg px-3.5 py-1.5 text-[11px] text-[#54656f] text-center shadow-2xs leading-relaxed">
                  🔒 Messages and files in this channel are stored in the database and visible only to assigned team members of{' '}
                  <strong className="text-[#111b21]">{project?.name || 'this project'}</strong>.
                </div>
              </div>

              {/* Messages Render Loop */}
              {loadingMessages ? (
                <div className="py-8 text-center text-xs text-[#54656f] font-semibold flex items-center justify-center gap-2">
                  <div className="w-5 h-5 border-2 border-[#00a884] border-t-transparent rounded-full animate-spin" />
                  <span>Loading messages from database...</span>
                </div>
              ) : visibleMessages.length > 0 ? (
                visibleMessages.map((msg) => {
                  const isMe = msg.isMe;
                  const canDelete = canDeleteMessage(msg);
                  const isSelected = selectedMsgIds.includes(String(msg.id));

                  return (
                    <div
                      key={msg.id}
                      className={`group flex items-end gap-1.5 ${isMe ? 'justify-end' : 'justify-start'}`}
                    >
                      {/* Checkbox for bulk deletion (Admin: any, Employee: their own only) */}
                      {canDelete && (
                        <div className={`pb-2 select-none ${isMe ? 'order-first' : 'order-last'}`}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectMsg(msg.id)}
                            className="w-4 h-4 accent-[#00a884] rounded cursor-pointer opacity-30 group-hover:opacity-100 transition-opacity"
                            title="Select message"
                          />
                        </div>
                      )}

                      {/* Delete single icon on hover (Admin: any, Employee: their own only) */}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSingle(msg.id)}
                          title="Delete message"
                          className={`p-1 text-[#667781] hover:text-[#ea4335] rounded-full hover:bg-white/60 transition-all opacity-0 group-hover:opacity-100 cursor-pointer mb-2 ${
                            isMe ? 'order-first' : 'order-last'
                          }`}
                        >
                          <Icon name="delete" size={15} />
                        </button>
                      )}

                      {/* Message Bubble */}
                      <div
                        className={`relative max-w-[85%] sm:max-w-[70%] md:max-w-[62%] rounded-xl px-3.5 py-2 shadow-xs transition-all ${
                          isSelected ? 'ring-2 ring-[#ea4335]' : ''
                        } ${
                          isMe
                            ? 'bg-[#d9fdd3] text-[#111b21] rounded-tr-xs'
                            : 'bg-[#ffffff] text-[#111b21] rounded-tl-xs border border-[#e9edef]'
                        }`}
                      >
                        {/* Sender Name in Group Chat */}
                        {activeChat.isGroup && !isMe && (
                          <div className="flex items-center gap-1.5 mb-1 select-none">
                            <span className="font-bold text-[12px] text-[#008069] leading-tight">
                              {msg.senderName}
                            </span>
                            {msg.senderRole && (
                              <span className="text-[10px] text-[#8696a0] font-medium">
                                • {msg.senderRole}
                              </span>
                            )}
                          </div>
                        )}
                        {/* Image Attachment Preview */}
                        {msg.image && (
                          <div className="mb-2 rounded-lg overflow-hidden border border-[#d1d7db]/40 bg-black/5">
                            <img
                              src={msg.image}
                              alt="Chat Attachment"
                              onClick={() => setPreviewImage(msg.image)}
                              className="max-h-[260px] w-full object-cover hover:scale-[1.02] transition-transform cursor-pointer"
                            />
                          </div>
                        )}
                        {/* Document Attachment Preview */}
                        {msg.document && (
                          <div className="mb-2 p-2.5 bg-black/5 rounded-lg border border-[#d1d7db]/60 flex items-center justify-between gap-3 select-none">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-10 h-10 rounded-lg bg-[#ba1a1a] text-white flex items-center justify-center font-bold text-xs flex-shrink-0 shadow-xs">
                                <Icon name="picture_as_pdf" size={20} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#111b21] truncate" title={msg.document.name}>
                                  {msg.document.name}
                                </p>
                                <span className="text-[10px] text-[#667781] font-semibold uppercase">
                                  {msg.document.size} • {msg.document.type}
                                </span>
                              </div>
                            </div>
                            <a
                              href={msg.document.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={msg.document.name}
                              className="p-1.5 rounded-full hover:bg-black/10 text-[#54656f] transition-colors cursor-pointer flex-shrink-0"
                              title="Download document"
                            >
                              <Icon name="download" size={18} />
                            </a>
                          </div>
                        )}
                        {/* Message Text Content - rendered strictly ONCE */}
                        {(() => {
                          const messageContent = (msg.caption && msg.caption.trim()) || (msg.text && msg.text.trim()) || '';
                          if (!messageContent) return null;
                          return (
                            <div className="text-[13.5px] leading-relaxed break-words font-normal">
                              {renderMessageTextWithLinks(messageContent)}
                            </div>
                          );
                        })()}
                        {/* Timestamp & WhatsApp Double Blue Ticks */}
                        <div className="flex items-center justify-end gap-1 mt-1 text-[11px] text-[#667781] select-none">
                          <span>{msg.time}</span>
                          {isMe && (() => {
                            const isSeenByOther = Boolean(
                              msg.seenBy &&
                              msg.seenBy.some((s) => {
                                const sId = String(s.userId || '');
                                const sName = String(s.name || '').toLowerCase();
                                const myId = String(currentUserId || '');
                                const myName = String(currentUserName || '').toLowerCase();
                                return (sId && sId !== myId) || (sName && sName !== myName);
                              })
                            );
                            if (isSeenByOther) {
                              return (
                                <span className="text-[#53bdeb] ml-0.5 inline-flex items-center" title="Read by teammate">
                                  <Icon name="done_all" size={16} />
                                </span>
                              );
                            }
                            if (msg.status === 'sending') {
                              return (
                                <span className="text-[#8696a0] ml-0.5 inline-flex items-center" title="Sending...">
                                  <Icon name="access_time" size={13} />
                                </span>
                              );
                            }
                            // Delivered to server
                            return (
                              <span className="text-[#8696a0] ml-0.5 inline-flex items-center" title="Delivered">
                                <Icon name="done_all" size={16} />
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-12 text-center text-[#8696a0] text-xs">
                  <Icon name="chat" size={32} className="mx-auto mb-2 opacity-40 text-[#00a884]" />
                  <p className="font-semibold text-sm text-[#111b21] mb-1">No messages in this thread yet</p>
                  <p>Send a message to start communicating with the team!</p>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Emoji Reaction Tray */}
            {showEmojiPicker && (
              <div className="px-4 py-2 bg-[#ffffff] border-t border-[#e9edef] flex items-center gap-2 overflow-x-auto shadow-sm select-none animate-fade-in">
                <span className="text-xs font-bold text-[#54656f] mr-1">Quick:</span>
                {['👍', '❤️', '🎉', '🔥', '😊', '🚀', '👏', '✅', '📌', '💡', '🎯', '⚡'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => addEmoji(emoji)}
                    className="text-xl p-1.5 rounded-lg hover:bg-[#f0f2f5] active:scale-125 transition-transform cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {/* Pending Attachment Preview Bar (Before Sending) */}
            {attachment && (
              <div className="px-4 py-2.5 bg-[#f0f2f5] border-t border-[#e9edef] flex items-center justify-between gap-3 animate-fade-in select-none">
                <div className="flex items-center gap-3 min-w-0">
                  {attachment.type === 'image' ? (
                    <img
                      src={attachment.previewUrl}
                      alt="Preview"
                      className="w-12 h-12 rounded-lg object-cover border border-[#d1d7db] shadow-2xs"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-[#ba1a1a] text-white flex items-center justify-center font-bold text-xs flex-shrink-0 shadow-2xs">
                      <Icon name="picture_as_pdf" size={24} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#111b21] truncate max-w-[320px]">
                      {attachment.name}
                    </p>
                    <span className="text-[11px] text-[#667781] font-semibold">
                      Ready to send • {attachment.size}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="p-1.5 rounded-full hover:bg-[#e9edef] text-[#54656f] hover:text-[#111b21] transition-colors cursor-pointer"
                  title="Remove attachment"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            )}
            {/* ── WhatsApp Bottom Input Bar ── */}
            <div className="px-3 sm:px-4 py-2.5 bg-[#f0f2f5] border-t border-[#e9edef] flex items-end gap-2 sm:gap-3 flex-shrink-0 select-none">
              {/* Emoji Toggle Button */}
              <button
                type="button"
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                title="Emojis"
                className={`p-2 mb-0.5 rounded-full transition-colors cursor-pointer flex-shrink-0 ${
                  showEmojiPicker ? 'bg-[#00a884] text-white' : 'text-[#54656f] hover:bg-[#e9edef]'
                }`}
              >
                <Icon name="sentiment_satisfied" size={22} />
              </button>
              {/* Attachments Dropdown Menu */}
              <div className="relative flex items-center gap-1 mb-0.5 flex-shrink-0">
                {/* Photo Upload Button */}
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  title="Attach Photo / Image"
                  className="p-2 rounded-full text-[#54656f] hover:bg-[#e9edef] active:bg-[#d1d7db] transition-colors cursor-pointer"
                >
                  <Icon name="image" size={22} />
                </button>

                {/* Document Upload Button */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach Document / File"
                  className="p-2 rounded-full text-[#54656f] hover:bg-[#e9edef] active:bg-[#d1d7db] transition-colors cursor-pointer"
                >
                  <Icon name="attach_file" size={22} />
                </button>

                {/* Hidden native file inputs */}
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.zip,.txt,.xlsx,.csv"
                  onChange={handleDocumentSelect}
                  className="hidden"
                />
              </div>
              {/* Message Text Input - Flexible Auto-Growing WhatsApp Pill Box */}
              <div className="flex-1 relative flex items-center bg-[#ffffff] rounded-2xl px-4 py-2.5 border border-[#e9edef] focus-within:ring-1 focus-within:ring-[#00a884] shadow-2xs transition-all min-h-[42px] max-h-[136px]">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputText}
                  onChange={handleInputChange}
                  onKeyDown={handleKeyDown}
                  onPaste={handlePasteImage}
                  placeholder={attachment ? "Add a caption... (optional)" : `Message ${activeChat.isGroup ? 'team group...' : `${activeChat.name}...`}`}
                  style={{
                    height: '24px',
                    minHeight: '24px',
                    maxHeight: '120px',
                    lineHeight: '20px',
                    overflowY: 'hidden',
                    scrollbarWidth: 'thin',
                    scrollbarColor: '#c1c1c1 transparent'
                  }}
                  className="w-full bg-transparent text-[14.5px] text-[#111b21] placeholder:text-[#8696a0] focus:outline-none resize-none leading-[20px]"
                />
              </div>
              {/* Send Button or Voice Note Button */}
              {inputText.trim() || attachment ? (
                <button
                  type="button"
                  disabled={sendingMessage}
                  onClick={handleSendMessage}
                  title="Send message (Enter)"
                  className="w-10 h-10 mb-0.5 rounded-full bg-[#00a884] hover:bg-[#008069] active:scale-95 text-white flex items-center justify-center shadow-md transition-all cursor-pointer flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {sendingMessage ? (
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Icon name="send" size={18} className="translate-x-0.5" />
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => toast.info('Voice message recording is coming soon.')}
                  title="Voice Message"
                  className="w-10 h-10 mb-0.5 rounded-full hover:bg-[#e9edef] text-[#54656f] flex items-center justify-center transition-colors cursor-pointer flex-shrink-0"
                >
                  <Icon name="mic" size={22} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {/* ── Photo Lightbox Modal ── */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[150] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setPreviewImage(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <img
              src={previewImage}
              alt="Enlarged preview"
              className="max-h-[85vh] max-w-full rounded-xl object-contain shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-white text-black shadow-lg flex items-center justify-center hover:bg-gray-200 transition-colors cursor-pointer"
            >
              <Icon name="close" size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}