import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useSelector } from 'react-redux';

import { useToast } from '../../../context/ToastContext';
import { useConfirmation } from '../../../context/ConfirmationContext';

import { getAdminChatConversations, deleteRequest } from '../../../api/requestsService';
import { toggleEmployeeReplyAccess } from '../../../api/employeeService';

import RequestChatModal from '../../../components/RequestChatModal';
import chatWebSocketService from '../../../api/chatWebSocketService';

const BASE_URL = import.meta.env.VITE_IMAGE_URL;

const resolveFileUrl = (path) => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) return path;
  return `${BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
};

// ── Main Component ────────────────────────────────────────────────────────────
function EmployeesRequest() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const targetEmployeeIdFromUrl = searchParams.get('employeeId');
  const adminObj = useSelector((state) => state.auth.user);
  const toast = useToast();
  const confirm = useConfirmation();
  const canEdit = adminObj?.role === 'admin' || !!adminObj?.permissions?.employeeRequests?.edit;
  const canDelete = adminObj?.role === 'admin' || !!adminObj?.permissions?.employeeRequests?.delete;

  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);

  // ── Filters ───────────────────────────────────────────────────────────────
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');
  const [selectedThreadKey, setSelectedThreadKey] = useState(null);
  const [chatFilterTab, setChatFilterTab] = useState('all'); // 'all' | 'unread'
  const [focusTrigger, setFocusTrigger] = useState(0);

  // ── Fetch lightweight chat conversations list ─────────────────────────────
  const fetchConversations = async (showLoading = false) => {
    try {
      if (showLoading) setLoading(true);
      const res = await getAdminChatConversations();
      if (res && res.success) {
        const formatted = (res.conversations || []).map((conv) => ({
          ...conv,
          key: conv.employeeId,
          photo: conv.photo ? resolveFileUrl(conv.photo) : null,
          replyAccess: Boolean(conv.replyAccess)
        }));
        setConversations(formatted);
      }
    } catch (err) {
      console.error('Failed to load chat conversations:', err);
      toast.error('Could not load chats from server.');
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchConversations(true);

    chatWebSocketService.connect({
      userId: adminObj?.id || adminObj?._id || 'admin123',
      role: adminObj?.role === 'subadmin' ? 'Subadmin' : 'Admin',
      name: adminObj?.name || 'Admin'
    });

    const unsubscribe = chatWebSocketService.subscribe((event) => {
      if (event.type === 'new_message' || event.type === 'thread_update' || event.type === 'messages_seen' || event.type === 'messages_deleted') {
        fetchConversations(false);
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const handleSelectThread = (thread) => {
    const threadKey = thread.key || thread.employeeId;
    setSelectedThreadKey(threadKey);
    setFocusTrigger((prev) => prev + 1);
    if (thread.hasUnread) {
      setConversations((prev) =>
        prev.map((c) =>
          c.employeeId === thread.employeeId ? { ...c, hasUnread: false } : c
        )
      );
      window.dispatchEvent(new Event('refreshBadgeCounts'));
    }
  };

  const handleDeleteRequest = async (thread) => {
    if (!thread.requestIds || thread.requestIds.length === 0) return;

    const isConfirmed = await confirm({
      title: 'Delete Message Thread',
      message: `Are you sure you want to delete all messages with ${thread.employeeName}? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      type: 'danger'
    });

    if (!isConfirmed) return;

    try {
      const deletePromises = thread.requestIds.map((rId) => deleteRequest(rId));
      await Promise.all(deletePromises);
      toast.success(`Message thread with ${thread.employeeName} deleted successfully`);
      fetchConversations(false);
    } catch (err) {
      console.error('Delete request error:', err);
      toast.error(err.response?.data?.message || 'Failed to delete message thread');
    }
  };

  const handleToggleReplyAccess = async (e, thread) => {
    e.stopPropagation();
    const empId = thread.employeeId;
    if (!empId) {
      toast.error('Employee ID not found');
      return;
    }
    const currentStatus = Boolean(thread.replyAccess);
    const newStatus = !currentStatus;

    // Optimistically update
    setConversations((prev) =>
      prev.map((c) =>
        c.employeeId === empId ? { ...c, replyAccess: newStatus } : c
      )
    );

    try {
      const res = await toggleEmployeeReplyAccess(empId, newStatus);
      if (res && res.success) {
        toast.success(`Reply access for ${thread.employeeName} turned ${newStatus ? 'ON' : 'OFF'}`);
      } else {
        setConversations((prev) =>
          prev.map((c) =>
            c.employeeId === empId ? { ...c, replyAccess: currentStatus } : c
          )
        );
        toast.error(res?.message || 'Failed to update reply access');
      }
    } catch (err) {
      setConversations((prev) =>
        prev.map((c) =>
          c.employeeId === empId ? { ...c, replyAccess: currentStatus } : c
        )
      );
      console.error('handleToggleReplyAccess error:', err);
      toast.error('Failed to update reply access');
    }
  };

  // ── Derived lists: Filter & Sort ───────────────────────────────────────────
  const filteredEmployees = useMemo(() => {
    return conversations.filter((emp) => {
      if (chatFilterTab === 'unread' && !emp.hasUnread) return false;

      const matchesSearch =
        !searchTerm ||
        emp.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (emp.latestMessage?.text || '').toLowerCase().includes(searchTerm.toLowerCase());

      let matchesDate = true;
      if (dateFilter) {
        if (!emp.latestDate) return false;
        const d = new Date(emp.latestDate);
        if (!isNaN(d.getTime())) {
          const yyyy = d.getFullYear();
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          matchesDate = `${yyyy}-${mm}-${dd}` === dateFilter;
        } else {
          matchesDate = String(emp.latestDate).startsWith(dateFilter);
        }
      }

      return matchesSearch && matchesDate;
    });
  }, [conversations, searchTerm, dateFilter, chatFilterTab]);

  const sortedEmployees = useMemo(() => {
    return [...filteredEmployees].sort((a, b) => {
      if (a.hasUnread && !b.hasUnread) return -1;
      if (!a.hasUnread && b.hasUnread) return 1;

      const dateA = a.latestDate ? new Date(a.latestDate).getTime() : 0;
      const dateB = b.latestDate ? new Date(b.latestDate).getTime() : 0;

      if (dateA && dateB) {
        return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
      }
      if (dateA && !dateB) return -1;
      if (!dateA && dateB) return 1;

      return (a.employeeName || '').localeCompare(b.employeeName || '');
    });
  }, [filteredEmployees, sortOrder]);

  // Auto-select thread from URL ?employeeId=... or first unread
  const hasAutoSelectedRef = useRef(false);
  useEffect(() => {
    if (targetEmployeeIdFromUrl && sortedEmployees.length > 0) {
      const match = sortedEmployees.find(
        (e) =>
          String(e.employeeId) === String(targetEmployeeIdFromUrl) ||
          String(e.key) === String(targetEmployeeIdFromUrl).toLowerCase()
      );
      if (match) {
        setSelectedThreadKey(match.key);
        return;
      }
    }

    if (!hasAutoSelectedRef.current && !selectedThreadKey && sortedEmployees.length > 0) {
      const firstUnread = sortedEmployees.find((e) => e.hasUnread);
      if (firstUnread) {
        hasAutoSelectedRef.current = true;
        setSelectedThreadKey(firstUnread.key);
      }
    }
  }, [targetEmployeeIdFromUrl, sortedEmployees.length, selectedThreadKey]);

  const selectedThread = useMemo(() => {
    if (!selectedThreadKey) return null;
    return conversations.find((t) => (t.key || t.employeeId) === selectedThreadKey) || null;
  }, [conversations, selectedThreadKey]);

  const activeChatRequest = useMemo(() => {
    if (!selectedThread) return null;
    return {
      _id: selectedThread.primaryRequestId || 'new',
      id: selectedThread.primaryRequestId || 'new',
      requestType: 'General Message',
      projectName: '—',
      moduleName: '—',
      requestMessage: '',
      requestTo: selectedThread.employeeName,
      employeeName: selectedThread.employeeName,
      employeeId: selectedThread.employeeId,
      employeePhoto: selectedThread.photo,
      replyAccess: Boolean(selectedThread.replyAccess),
      allRequestIds: selectedThread.requestIds || [],
      isEmployeeThread: true
    };
  }, [selectedThread]);

  const totalUnreadChats = useMemo(() => {
    return conversations.filter((e) => e.hasUnread).length;
  }, [conversations]);

  const formatWhatsAppTime = (dateInput) => {
    if (!dateInput) return '';
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return '';

    const now = new Date();
    const isToday =
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();

    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYesterday =
      date.getDate() === yesterday.getDate() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getFullYear() === yesterday.getFullYear();

    if (isToday) {
      return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
    }
    if (isYesterday) {
      return 'Yesterday';
    }
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  const getLatestSnippet = (item) => {
    if (item.latestMessage) {
      return item.latestMessage;
    }
    return { text: 'Click to start conversation', isFromMe: false, isPlaceholder: true };
  };


  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Message</h2>
            <FrequentlyAccessedStar
              name="Message"
              path="/admin/employee-requests"
              icon="forum"
              size={22}
            />
          </div>
        
        </div>
      </div>

      {/* ── WhatsApp Web Split-Screen Interface ── */}
      <div className="h-[calc(100vh-140px)] min-h-[580px] max-h-[880px] bg-white rounded-2xl shadow-xl border border-[#d1d7db] flex overflow-hidden">
        {/* ── Left Sidebar (WhatsApp Chats List) ── */}
        <div className={`w-full md:w-[360px] lg:w-[410px] xl:w-[440px] flex-shrink-0 flex flex-col bg-white border-r border-[#e9edef] ${
            selectedThreadKey ? 'hidden md:flex' : 'flex'
          }`}>
            {/* Sidebar Header (#f0f2f5) */}
            <div className="px-4 py-3 bg-[#f0f2f5] border-b border-[#e9edef] flex items-center justify-between gap-3 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#00a884] text-white flex items-center justify-center font-bold shadow-xs">
                  <Icon name="admin_panel_settings" size={22} className="text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[#111b21] font-bold text-[16px] leading-tight">Chats</h2>
                    {totalUnreadChats > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#25d366] text-white text-[11px] font-bold">
                        {totalUnreadChats} unread
                      </span>
                    )}
                  </div>
                 
                </div>
              </div>
            </div>

            {/* WhatsApp Search & Filter Bar */}
            <div className="p-2.5 bg-white border-b border-[#f0f2f5] space-y-2 flex-shrink-0">
              <div className="relative flex items-center bg-[#f0f2f5] rounded-lg px-3 py-1.5 focus-within:ring-2 focus-within:ring-[#00a884]/40 transition-all">
                <Icon name="search" size={18} className="text-[#54656f] mr-2 flex-shrink-0" />
                <input
                  type="text"
                  placeholder="Search or start new chat"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-transparent border-none outline-none text-xs text-[#111b21] placeholder:text-[#54656f] font-medium"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="text-[#54656f] hover:text-[#111b21] p-0.5 rounded cursor-pointer"
                  >
                    <Icon name="close" size={16} />
                  </button>
                )}
              </div>

              {/* WhatsApp Quick Filter Pills (All / Unread / Date) */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                <button
                  type="button"
                  onClick={() => setChatFilterTab('all')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer flex-shrink-0 ${
                    chatFilterTab === 'all'
                      ? 'bg-[#e7fce3] text-[#008069] border border-[#00a884]/30'
                      : 'bg-[#f0f2f5] text-[#54656f] hover:bg-[#e9edef]'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setChatFilterTab('unread')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer flex-shrink-0 flex items-center gap-1.5 ${
                    chatFilterTab === 'unread'
                      ? 'bg-[#e7fce3] text-[#008069] border border-[#00a884]/30'
                      : 'bg-[#f0f2f5] text-[#54656f] hover:bg-[#e9edef]'
                  }`}
                >
                  <span>Unread</span>
                  {totalUnreadChats > 0 && (
                    <span className="w-4 h-4 rounded-full bg-[#25d366] text-white text-[10px] font-bold flex items-center justify-center">
                      {totalUnreadChats}
                    </span>
                  )}
                </button>

        
              </div>
            </div>

            {/* WhatsApp Conversations List */}
            <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-[#f0f2f5] bg-white">
              {loading ? (
                <div className="p-8 text-center text-[#667781] space-y-2">
                  <Icon name="progress_activity" size={28} className="animate-spin text-[#00a884]" />
                  <p className="text-xs font-semibold">Loading chats...</p>
                </div>
              ) : sortedEmployees.length === 0 ? (
                <div className="p-8 text-center text-[#667781] space-y-2">
                  <Icon name="search_off" size={32} className="text-[#8696a0]" />
                  <p className="text-sm font-semibold text-[#111b21]">No chats found</p>
                  <p className="text-xs text-[#8696a0]">
                    {searchTerm ? 'Try searching a different name' : 'No employee messages available'}
                  </p>
                </div>
              ) : (
                sortedEmployees.map((item) => {
                  const isSelected = selectedThreadKey === item.key;
                  const snippet = getLatestSnippet(item);

                  return (
                    <div
                      key={item.key}
                      onClick={() => handleSelectThread(item)}
                      className={`group relative flex items-center gap-3 px-3.5 py-3 cursor-pointer transition-colors border-b border-[#f0f2f5] select-none ${
                        isSelected
                          ? 'bg-[#f0f2f5] border-l-4 border-l-[#00a884]'
                          : 'hover:bg-[#f5f6f6] bg-white'
                      }`}
                    >
                      {/* Contact Avatar */}
                      <div className="relative flex-shrink-0">
                        {item.photo ? (
                          <img
                            src={item.photo}
                            alt=""
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                              if (e.currentTarget.nextSibling) {
                                e.currentTarget.nextSibling.style.display = 'flex';
                              }
                            }}
                            className="w-12 h-12 rounded-full object-cover border border-[#d1d7db]"
                          />
                        ) : null}
                        <div
                          className={`w-12 h-12 rounded-full bg-[#128c7e] text-white items-center justify-center font-bold text-base shadow-2xs ${item.photo ? 'hidden' : 'flex'}`}
                        >
                          {(item.employeeName || 'U').charAt(0).toUpperCase()}
                        </div>
                        {/* Online indicator */}
                        <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#00a884] border-2 border-white" />
                      </div>

                      {/* Conversation Details */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-[#111b21] text-[15px] truncate group-hover:text-[#008069] transition-colors min-w-0 flex-1">
                            {item.employeeName}
                          </span>

                          <div className="flex items-center gap-2 flex-shrink-0">
                            {item.latestDate && (
                              <span className={`text-[11px] font-medium ${
                                item.hasUnread ? 'text-[#00a884] font-bold' : 'text-[#667781]'
                              }`}>
                                {formatWhatsAppTime(item.latestDate)}
                              </span>
                            )}

                            {/* Reply Access Toggle Button in right corner after the time */}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={(e) => handleToggleReplyAccess(e, item)}
                                title={`Click to turn ${item.replyAccess ? 'OFF' : 'ON'} reply access for ${item.employeeName}`}
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-all cursor-pointer flex-shrink-0 select-none active:scale-95 ${
                                  item.replyAccess
                                    ? 'bg-[#e7fce3] text-[#008069] border-[#00a884]/40 hover:bg-[#d8f8d2]'
                                    : 'bg-[#f0f2f5] text-[#667781] border-[#d1d7db] hover:bg-[#e9edef] hover:text-[#111b21]'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${item.replyAccess ? 'bg-[#25d366]' : 'bg-[#8696a0]'}`} />
                                <span>{item.replyAccess ? 'Reply ON' : 'Reply OFF'}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 min-w-0 flex-1 text-[13px] text-[#667781] truncate">
                            {snippet.isFromMe && (
                              <span className={`inline-flex items-center flex-shrink-0 ${
                                snippet.seen ? 'text-[#53bdeb]' : 'text-[#8696a0]'
                              }`}>
                                <Icon name="done_all" size={15} />
                              </span>
                            )}
                            <span className={`truncate ${snippet.isPlaceholder ? 'italic text-[#8696a0]' : ''}`}>
                              {snippet.text}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {item.hasUnread && (
                              <span className="px-1.5 min-w-[20px] h-[20px] rounded-full bg-[#25d366] text-white font-bold text-[11px] flex items-center justify-center shadow-xs">
                                1
                              </span>
                            )}

                            {canDelete && item.requestIds && item.requestIds.length > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteRequest(item);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-1 rounded-full text-[#667781] hover:text-[#ea4335] hover:bg-[#e9edef] transition-all cursor-pointer"
                                title="Delete message thread"
                              >
                                <Icon name="delete" size={16} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* ── Right Pane (Active WhatsApp Chat Area or Welcome Screen) ── */}
          <div className={`flex-1 flex flex-col h-full bg-[#efeae2] relative overflow-hidden ${
            !selectedThreadKey ? 'hidden md:flex' : 'flex'
          }`}>
            {selectedThread ? (
              <RequestChatModal
                inline={true}
                request={activeChatRequest}
                currentUserRole={adminObj?.role === 'subadmin' ? 'Subadmin' : 'Admin'}
                currentUserName={adminObj?.name || (adminObj?.role === 'subadmin' ? 'Subadmin' : 'Admin')}
                onClose={() => setSelectedThreadKey(null)}
                onBack={() => setSelectedThreadKey(null)}
                onStatusUpdated={() => fetchConversations(false)}
                onReplyAccessToggled={(empId, newStatus) => {
                  setConversations((prev) =>
                    prev.map((c) =>
                      c.employeeId === empId ? { ...c, replyAccess: newStatus } : c
                    )
                  );
                }}
                readOnly={!canEdit}
                focusTrigger={focusTrigger}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center bg-[#f0f2f5] p-6 text-center border-b-[6px] border-[#00a884] select-none">
                <div className="max-w-[460px] flex flex-col items-center space-y-4">
                  <div className="w-24 h-24 rounded-full bg-white shadow-sm flex items-center justify-center text-[#00a884] border border-[#d1d7db]">
                    <Icon name="chat" size={48} />
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-xl font-bold text-[#111b21]"> Chat Application for Jayam Solutions</h3>
                    <p className="text-sm text-[#667781] leading-relaxed">
                      Send and receive messages to employees in real-time. Select a conversation from the left sidebar to start chatting.
                    </p>
                  </div>

                  {sortedEmployees.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSelectThread(sortedEmployees[0])}
                      className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#00a884] hover:bg-[#008f6f] text-white font-bold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-95"
                    >
                      <Icon name="forum" size={18} />
                      Open Recent Chat ({sortedEmployees[0].employeeName})
                    </button>
                  )}

                
                </div>
              </div>
            )}
          </div>
        </div>


    </div>
  );
}

export default EmployeesRequest;
