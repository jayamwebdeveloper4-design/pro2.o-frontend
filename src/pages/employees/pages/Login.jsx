import Icon from '../../../components/Icon';
import { useState, useEffect, useRef } from 'react'

import { useParams } from 'react-router-dom'

import { useDispatch } from 'react-redux'

import { useToast } from '../../../context/ToastContext'

import { setUser } from '../../../store/slices/authSlice'

import { loginEmployee, getPublicEmployeeById, syncOfflineAttendance, createTimeSheet, updateTimeSheet, getTimeSheets } from '../../../api/employeeService'
import { checkClientIpStatus } from '../../../api/ipService'
import chatWebSocketService from '../../../api/chatWebSocketService'

import { saveOfflineAttendance, saveOfflineTimesheet, removeSyncedTimesheets } from '../../../utils/offlineDb'

import { syncOfflineData } from '../../../services/syncService'
import { isSameDayStr } from '../../../utils/dateFormatter'


function EmployeeLogin({ onLoginSuccess }) {
  const toast = useToast()
  const dispatch = useDispatch()

  useEffect(() => {
    document.title = 'Employee Login | Jayam Web Solutions';
    sessionStorage.removeItem('intentional_logout');
    const logoutMsg = sessionStorage.getItem('logout_notification');
    if (logoutMsg) {
      toast.error(logoutMsg);
      sessionStorage.removeItem('logout_notification');
    }
  }, [toast]);
  const { id } = useParams()
  const [isLoading, setIsLoading] = useState(false)
  const [employeeProfile, setEmployeeProfile] = useState(null)
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [ipStatus, setIpStatus] = useState('idle') // 'idle' | 'pending' | 'approved' | 'approved_early' | 'rejected'
  const [ipCountdown, setIpCountdown] = useState(0)
  const [blockedIpAddress, setBlockedIpAddress] = useState('')
  const [shiftStartTimeStr, setShiftStartTimeStr] = useState('09:30 AM')
  const isSubmittingRef = useRef(false)
  const handleLoginRef = useRef(null)
  const earlyUnlockTimerRef = useRef(null)

  const getFileURL = (pathStr) => {
    if (!pathStr) return ''
    if (pathStr.startsWith('http://') || pathStr.startsWith('https://')) return pathStr
    const backendBase = (import.meta.env.VITE_IMAGE_URL).replace('/projectManagement/api', '')
    return `${backendBase}${pathStr}`
  }

  const isShiftStartPassed = (targetTimeStr = '09:30 AM') => {
    const now = new Date()
    const match = targetTimeStr.match(/(\d+):(\d+)\s*(AM|PM)/i)
    let targetHour = 9
    let targetMinute = 30
    if (match) {
      targetHour = parseInt(match[1], 10)
      targetMinute = parseInt(match[2], 10)
      const period = match[3].toUpperCase()
      if (period === 'PM' && targetHour < 12) targetHour += 12
      if (period === 'AM' && targetHour === 12) targetHour = 0
    }
    const nowMinutes = now.getHours() * 60 + now.getMinutes()
    const targetMinutes = targetHour * 60 + targetMinute
    return nowMinutes >= targetMinutes
  }

  const scheduleEarlyShiftUnlock = (targetTimeStr = '09:30 AM') => {
    setIpStatus('approved_early')
    setShiftStartTimeStr(targetTimeStr)

    const now = new Date()
    const match = targetTimeStr.match(/(\d+):(\d+)\s*(AM|PM)/i)
    let targetHour = 9
    let targetMinute = 30
    if (match) {
      targetHour = parseInt(match[1], 10)
      targetMinute = parseInt(match[2], 10)
      const period = match[3].toUpperCase()
      if (period === 'PM' && targetHour < 12) targetHour += 12
      if (period === 'AM' && targetHour === 12) targetHour = 0
    }

    const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), targetHour, targetMinute, 0, 0)
    const delayMs = targetDate.getTime() - now.getTime()

    if (delayMs <= 0) {
      setIpStatus('approved')
      toast.success('Admin accepted your IP address! Logging in...')
      if (handleLoginRef.current) {
        handleLoginRef.current()
      }
      return
    }

    toast.success(`IP Approved by Admin! Portal login will open automatically at ${targetTimeStr}.`)
    if (earlyUnlockTimerRef.current) {
      clearTimeout(earlyUnlockTimerRef.current)
    }
    earlyUnlockTimerRef.current = setTimeout(() => {
      setIpStatus('approved')
      toast.success('Shift start time reached! Logging into portal...')
      if (handleLoginRef.current) {
        handleLoginRef.current()
      }
    }, delayMs)
  }

  // Synchronize IP cooldown & approval state on mount / profile load
  useEffect(() => {
    const empId = id || employeeProfile?._id || localStorage.getItem('lastEmployeeId')
    if (!empId) return

    const blockedIpCooldownKey = `blocked_ip_cooldown_${empId}`
    const lastBlockedTime = parseInt(sessionStorage.getItem(blockedIpCooldownKey) || '0', 10)
    const savedIp = sessionStorage.getItem(`blocked_ip_addr_${empId}`) || ''
    const savedShiftTime = sessionStorage.getItem(`shift_start_time_${empId}`) || '09:30 AM'
    if (savedIp) {
      setBlockedIpAddress(savedIp)
      chatWebSocketService.watchIp(savedIp)
    }
    if (savedShiftTime) {
      setShiftStartTimeStr(savedShiftTime)
    }

    const nowTime = Date.now()
    if (lastBlockedTime && nowTime - lastBlockedTime < 60000) {
      const remainingSecs = Math.ceil((60000 - (nowTime - lastBlockedTime)) / 1000)
      setIpCountdown(remainingSecs)
      setIpStatus('pending')

      // One-time check in case Admin approved while page was closed
      checkClientIpStatus()
        .then((res) => {
          if (res?.status === 'approved') {
            sessionStorage.removeItem(blockedIpCooldownKey)
            setIpCountdown(0)
            if (!isShiftStartPassed(savedShiftTime)) {
              scheduleEarlyShiftUnlock(savedShiftTime)
            } else {
              setIpStatus('approved')
            }
          } else if (res?.status === 'rejected') {
            sessionStorage.removeItem(blockedIpCooldownKey)
            setIpCountdown(0)
            setIpStatus('rejected')
          }
        })
        .catch(() => {})
    } else if (lastBlockedTime && nowTime - lastBlockedTime >= 60000) {
      sessionStorage.removeItem(blockedIpCooldownKey)
      setIpCountdown(0)
      setIpStatus('idle')
    }
  }, [id, employeeProfile])

  // Real-time WebSocket synchronization for IP authorization
  useEffect(() => {
    const unsubscribe = chatWebSocketService.subscribe((event) => {
      if (event?.type === 'ip_status_changed') {
        const { status, ipAddress } = event
        if (blockedIpAddress && ipAddress && blockedIpAddress !== ipAddress) {
          return
        }

        const empId = id || employeeProfile?._id || localStorage.getItem('lastEmployeeId')
        if (empId) {
          sessionStorage.removeItem(`blocked_ip_cooldown_${empId}`)
        }
        setIpCountdown(0)

        if (status === 'approved') {
          if (!isShiftStartPassed(shiftStartTimeStr)) {
            scheduleEarlyShiftUnlock(shiftStartTimeStr)
          } else {
            setIpStatus('approved')
            toast.success('Admin accepted your IP address! Logging in...')
            if (handleLoginRef.current) {
              handleLoginRef.current()
            }
          }
        } else if (status === 'rejected') {
          setIpStatus('rejected')
          toast.error('Your network IP access request was rejected by Admin.')
        }
      }
    })

    return () => {
      unsubscribe()
      if (earlyUnlockTimerRef.current) {
        clearTimeout(earlyUnlockTimerRef.current)
      }
    }
  }, [blockedIpAddress, id, employeeProfile, shiftStartTimeStr, toast])

  // Countdown timer for 60s cooldown
  useEffect(() => {
    let timer = null
    if (ipCountdown > 0) {
      timer = setInterval(() => {
        setIpCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer)
            const empId = id || employeeProfile?._id || localStorage.getItem('lastEmployeeId')
            if (empId) {
              sessionStorage.removeItem(`blocked_ip_cooldown_${empId}`)
            }
            setIpStatus((current) => (current === 'pending' ? 'idle' : current))
            return 0
          }
          return prev - 1
        })
      }, 1000)
    }
    return () => {
      if (timer) clearInterval(timer)
    }
  }, [ipCountdown, id, employeeProfile])

  // Fetch employee profile details using ID param from URL
  useEffect(() => {
    const fetchEmployeeDetails = async () => {
      const targetId = (id && id !== 'login') ? id : localStorage.getItem('lastEmployeeId')
      if (!targetId) return

      const isValidObjectId = /^[0-9a-fA-F]{24}$/.test(targetId)
      if (!isValidObjectId) {
        toast.error("Invalid employee link format.")
        return
      }

      setIsLoading(true)
      try {
        if (navigator.onLine) {
          const res = await getPublicEmployeeById(targetId)
          if (res && res.employee) {
            setEmployeeProfile(res.employee)
            localStorage.setItem(`cached_employee_${targetId}`, JSON.stringify(res.employee))
            localStorage.setItem('lastEmployeeId', targetId)
          }
        } else {
          const cached = localStorage.getItem(`cached_employee_${targetId}`)
          if (cached) {
            setEmployeeProfile(JSON.parse(cached))
          }
        }
      } catch (err) {
        console.error("Failed to fetch employee details by ID:", err)
        const cached = localStorage.getItem(`cached_employee_${targetId}`)
        if (cached) {
          try {
            setEmployeeProfile(JSON.parse(cached))
          } catch (e) {
            console.error("Failed to parse cached employee profile:", e)
          }
        } else {
          const msg = err.response?.data?.message || "Employee profile not found for this link."
          toast.error(msg)
        }
      } finally {
        setIsLoading(false)
      }
    }

    fetchEmployeeDetails()
  }, [id])

  // Track online/offline status & auto-sync logs to DB when connection restores
  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true)
      toast.success("Network connection restored! Syncing offline logs...")
      await syncOfflineData()
      localStorage.removeItem('offline_attendance_queue')
    }

    const handleOffline = () => {
      setIsOnline(false)
      toast.warning("Working offline. Login activity will be stored locally in IndexedDB and synced when online.")
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    if (navigator.onLine) {
      syncOfflineData().then(() => {
        localStorage.removeItem('offline_attendance_queue')
      })
    }

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const completeLunchBreakIfActive = async (empId) => {
    const activeLunchStr = localStorage.getItem(`activeLunchBreak_${empId}`)
    if (!activeLunchStr) return

    try {
      const activeLunch = JSON.parse(activeLunchStr)
      const endTimeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
      const todayDate = activeLunch.date || new Date().toLocaleDateString('en-CA')

      if (navigator.onLine) {
        let updated = false
        if (activeLunch.timesheetId) {
          try {
            await updateTimeSheet(activeLunch.timesheetId, {
              date: todayDate,
              endingTime: endTimeStr,
              status: 'Completed',
            })
            updated = true
          } catch (err) {
            console.error("Failed to update timesheet by ID, will search logs:", err)
          }
        }

        if (!updated) {
          try {
            const res = await getTimeSheets(todayDate)
            const pendingLunch = res?.timeSheets?.find(
              (ts) => (ts.task === 'Lunch Break' || ts.taskDetails === 'Lunch Break') && ts.status === 'Pending' && isSameDayStr(ts.date, todayDate)
            )
            if (pendingLunch) {
              await updateTimeSheet(pendingLunch.id || pendingLunch._id, {
                date: todayDate,
                endingTime: endTimeStr,
                status: 'Completed',
              })
              updated = true
            }
          } catch (err) {
            console.error("Failed to search/update timesheet:", err)
          }
        }

        if (!updated) {
          await createTimeSheet({
            employeeId: empId,
            date: todayDate,
            taskDetails: 'Lunch Break',
            startingTime: activeLunch.startTime,
            endingTime: endTimeStr,
            status: 'Completed',
          })
        }

        // Clean up offline timesheet if it had an offline UUID
        if (activeLunch.timesheetId) {
          try {
            await removeSyncedTimesheets([activeLunch.timesheetId]);
          } catch (err) {
            console.error("Failed to remove offline timesheet from IndexedDB:", err);
          }
        }
        try {
          await syncOfflineData();
        } catch (syncErr) {
          console.error("Failed to sync offline data in login:", syncErr);
        }
      } else {
        await saveOfflineTimesheet({
          offlineId: activeLunch.timesheetId,
          employeeId: empId,
          date: todayDate,
          taskDetails: 'Lunch Break',
          startingTime: activeLunch.startTime,
          endingTime: endTimeStr,
          status: 'Completed',
        })
      }

      localStorage.setItem(`lunch_completed_${empId}_${todayDate}`, 'true')
      localStorage.removeItem(`activeLunchBreak_${empId}`)
      toast.success(`Lunch Break Completed! Time recorded: ${activeLunch.startTime} - ${endTimeStr}`)
    } catch (err) {
      console.error("Error completing lunch break:", err)
      localStorage.removeItem(`activeLunchBreak_${empId}`)
    }
  }

  const handleLogin = async (e) => {
    if (e && e.preventDefault) e.preventDefault()

    const empId = id || employeeProfile?._id || localStorage.getItem('lastEmployeeId')
    if (!empId) {
      toast.error('Employee ID is missing.')
      return
    }

    if (isLoading || isSubmittingRef.current) return

    // 1-minute cooldown throttling for blocked IP access requests
    const blockedIpCooldownKey = `blocked_ip_cooldown_${empId}`
    const lastBlockedTime = parseInt(sessionStorage.getItem(blockedIpCooldownKey) || '0', 10)
    const nowTime = Date.now()
    if (lastBlockedTime && (nowTime - lastBlockedTime < 60000)) {
      const remainingSecs = Math.ceil((60000 - (nowTime - lastBlockedTime)) / 1000)

      // Quickly check if Admin has already approved this IP
      try {
        const res = await checkClientIpStatus()
        if (res && res.status === 'approved') {
          sessionStorage.removeItem(blockedIpCooldownKey)
          setIpCountdown(0)
          setIpStatus('approved')
          // Admin approved! Proceed straight to login below without blocking
        } else if (res && res.status === 'rejected') {
          sessionStorage.removeItem(blockedIpCooldownKey)
          setIpCountdown(0)
          setIpStatus('rejected')
          toast.error('Your network IP access request was rejected by Admin.')
          return
        } else {
          toast.warning(`IP Access request already submitted. Waiting for Admin approval (${remainingSecs}s remaining).`)
          return
        }
      } catch (err) {
        toast.warning(`IP Access request already submitted. Please wait ${remainingSecs}s before retrying.`)
        return
      }
    }

    isSubmittingRef.current = true
    setIsLoading(true)

    // Handle offline login timestamping & offline login state dispatch
    if (!navigator.onLine) {
      const now = new Date()
      const todayDate = now.toLocaleDateString("en-CA")
      const loginTime = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true })
      const isLunchReturn = !!localStorage.getItem(`activeLunchBreak_${empId}`)

      if (!isLunchReturn) {
        try {
          await saveOfflineAttendance({
            employeeId: empId,
            type: 'login',
            date: todayDate,
            time: loginTime
          })

          const offlineLog = {
            employeeId: empId,
            logs: [{ type: 'login', date: todayDate, time: loginTime, timestamp: now.toISOString() }]
          }

          const existingQueue = JSON.parse(localStorage.getItem('offline_attendance_queue') || '[]')
          existingQueue.push(offlineLog)
          localStorage.setItem('offline_attendance_queue', JSON.stringify(existingQueue))
        } catch (err) {
          console.error("Failed to record offline login:", err)
        }
      }

      const cachedUser = employeeProfile || JSON.parse(localStorage.getItem(`cached_employee_${empId}`) || 'null')
      if (cachedUser) {
        await completeLunchBreakIfActive(empId)
        dispatch(setUser({ user: cachedUser, role: 'employee' }))
        toast.success(`Welcome back (Offline Mode), ${cachedUser.name}!`)
        setIsLoading(false)
        if (onLoginSuccess) onLoginSuccess()
        return
      } else {
        toast.error('Offline employee data not found. Connect to internet to login.')
        setIsLoading(false)
        return
      }
    }

    try {
      const isLunchReturn = !!localStorage.getItem(`activeLunchBreak_${empId}`)
      const data = await loginEmployee({ id: empId, isLunchReturn })
      if (data && data.employee) {
        localStorage.setItem(`cached_employee_${empId}`, JSON.stringify(data.employee))
        localStorage.setItem('lastEmployeeId', empId)
        if (data.token) {
          localStorage.setItem('pm_employee_token', data.token)
        }
        sessionStorage.removeItem(blockedIpCooldownKey)
        setIpCountdown(0)
        setIpStatus('idle')
        await completeLunchBreakIfActive(empId)
        dispatch(setUser({ user: data.employee, role: 'employee' }))
        toast.success(`Welcome, ${data.employee.name}! Successfully signed in.`)
        if (onLoginSuccess) onLoginSuccess()
      }
    } catch (error) {
      if (error.response?.data?.isIpBlocked) {
        const clientIp = error.response.data.ipAddress || ''
        const startTime = error.response.data.startTimeStr || '09:30 AM'
        if (startTime) setShiftStartTimeStr(startTime)
        setBlockedIpAddress(clientIp)
        sessionStorage.setItem(`blocked_ip_cooldown_${empId}`, Date.now().toString())
        sessionStorage.setItem(`blocked_ip_addr_${empId}`, clientIp)
        sessionStorage.setItem(`shift_start_time_${empId}`, startTime)
        setIpCountdown(60)
        setIpStatus('pending')

        // Subscribe to real-time WebSocket room ip_<clientIp>
        if (clientIp) {
          chatWebSocketService.watchIp(clientIp)
        }

        toast.error(error.response.data.message || 'Access Denied: Your network IP address is not authorized.')
        return
      }

      if (error.response?.data?.isEarlyArrival) {
        const startTime = error.response.data.startTimeStr || '09:30 AM'
        scheduleEarlyShiftUnlock(startTime)
        toast.warning(error.response.data.message || `Login is permitted only after ${startTime}.`)
        return
      }

      if (error.response?.data?.message) {
        toast.error(error.response.data.message)
        return
      }

      if (!navigator.onLine || error.code === 'ERR_NETWORK' || !error.response) {
        const cachedUser = employeeProfile || JSON.parse(localStorage.getItem(`cached_employee_${empId}`) || 'null')
        if (cachedUser) {
          await completeLunchBreakIfActive(empId)
          dispatch(setUser({ user: cachedUser, role: 'employee' }))
          toast.success(`Welcome back (Offline Mode), ${cachedUser.name}!`)
          if (onLoginSuccess) onLoginSuccess()
          return
        }
      }
      const message =
        error.response?.data?.message ||
        error.message ||
        'Failed to log in employee.'
      toast.error(message)
    } finally {
      isSubmittingRef.current = false
      setIsLoading(false)
    }
  }

  handleLoginRef.current = handleLogin


  return (
    <div className="w-full max-w-[480px] mx-auto relative z-10 transition-all duration-300">
      {/* Online/Offline Status Indicator */}
      <div className="mb-3 flex justify-between items-center px-1">
        <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full border shadow-xs ${isOnline
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-amber-50 text-amber-900 border-amber-300'
          }`}>
          <span className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
          {isOnline ? 'Network Online' : 'Working Offline (Auto-Sync Enabled)'}
        </span>
      </div>

      {/* Main Login Card */}
      <div className="login-card bg-surface-container-lowest transition-all duration-300 transform hover:translate-y-[-2px] rounded-2xl shadow-xl border border-outline-variant/20 overflow-hidden">
        {/* Header */}
        <div className="py-4 px-6 flex items-center justify-between gap-4 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent border-b border-surface-container-highest/30">
          <div className="flex-shrink-0">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-sm select-none transition-all duration-300">
              <Icon name="badge" size={32} />
            </div>
          </div>
          <div className="text-right">
            <h2 className="text-[#2c364a] font-bold text-[20px] tracking-tight">Employee Portal</h2>
            <p className="text-[#545f73] text-xs font-medium mt-0.5">Jayam Project Management</p>
          </div>
        </div>

        {/* Profile Details & Login Action */}
        <div className="p-6">
          <div className="space-y-5 py-2">
            {employeeProfile ? (
              <div className="p-4 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent rounded-2xl border border-primary/20 flex flex-col items-center text-center gap-3 shadow-xs">
                {employeeProfile.photo ? (
                  <img
                    src={getFileURL(employeeProfile.photo)}
                    alt={employeeProfile.name}
                    className="w-20 h-20 rounded-full object-cover border-4 border-white shadow-md"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-primary text-white flex items-center justify-center font-bold text-3xl shadow-md">
                    {employeeProfile.name ? employeeProfile.name.charAt(0) : 'E'}
                  </div>
                )}

                <div className="space-y-1">
                  <h3 className="font-bold text-on-surface text-lg flex items-center justify-center gap-2">
                    {employeeProfile.name}
                  </h3>
                  <span className="inline-block text-xs bg-primary text-white px-3 py-0.5 rounded-full font-bold shadow-xs">
                    {employeeProfile.position || employeeProfile.role || 'Employee'}
                  </span>
                  <p className="text-xs text-on-surface-variant font-medium mt-1">{employeeProfile.email}</p>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center text-sm text-on-surface-variant font-medium">
                {isLoading ? 'Loading employee profile...' : 'Invalid Employee URL'}
              </div>
            )}

            {/* IP Verification Status Notice */}
            {ipStatus === 'approved_early' && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200/80 rounded-xl text-emerald-900 text-xs flex flex-col gap-1.5 shadow-2xs">
                <div className="flex items-center gap-1.5 font-bold text-emerald-700">
                  <Icon name="check_circle" size={18} className="text-emerald-600 shrink-0" />
                  <span>IP Approved by Admin</span>
                </div>
                <p className="text-emerald-800/90 leading-relaxed text-[11px]">
                  Your IP address has been verified and allowed. Portal login will open automatically at {shiftStartTimeStr}.
                </p>
              </div>
            )}

            {ipStatus === 'pending' && ipCountdown > 0 && (
              <div className="p-3.5 bg-amber-50 border border-amber-200/80 rounded-xl text-amber-900 text-xs flex flex-col gap-1.5 shadow-2xs">
                <div className="flex items-center justify-between font-bold">
                  <span className="flex items-center gap-1.5 text-amber-700">
                    <Icon name="verified_user" size={16} className="text-amber-600 animate-pulse" />
                    IP Approval Pending
                  </span>
                  <span className="bg-amber-600 text-white px-2 py-0.5 rounded-full font-mono font-bold text-[11px] shadow-2xs">
                    {ipCountdown}s
                  </span>
                </div>
                <p className="text-amber-800/90 leading-relaxed text-[11px]">
                  Approval request sent to Admin{blockedIpAddress ? ` for IP: ${blockedIpAddress}` : ''}. You will be logged in immediately once Admin accepts.
                </p>
              </div>
            )}

            {ipStatus === 'rejected' && (
              <div className="p-3 bg-rose-50 border border-rose-200/80 rounded-xl text-rose-800 text-xs flex items-center gap-2 shadow-2xs">
                <Icon name="cancel" size={18} className="text-rose-600 shrink-0" />
                <span className="text-[11px]">IP request was rejected by Admin. Please contact management for access.</span>
              </div>
            )}

            {/* Direct Login Button */}
            <button
              type="button"
              onClick={handleLogin}
              disabled={isLoading || !employeeProfile || ipStatus === 'approved_early'}
              className={`w-full py-3.5 px-6 text-white font-bold rounded-xl shadow-md hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed text-base ${
                ipStatus === 'approved_early'
                  ? 'bg-emerald-600'
                  : ipStatus === 'pending' && ipCountdown > 0
                  ? 'bg-amber-600 hover:bg-amber-500'
                  : 'bg-primary'
              }`}
            >
              {isLoading ? (
                <>
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  {ipStatus === 'approved' ? 'IP Approved! Signing In...' : 'Signing In...'}
                </>
              ) : ipStatus === 'approved_early' ? (
                <>
                  <Icon name="schedule" size={20} className="animate-pulse text-white" />
                  <span>Unlocks Automatically at {shiftStartTimeStr}</span>
                </>
              ) : ipStatus === 'pending' && ipCountdown > 0 ? (
                <>
                  <Icon name="hourglass_top" size={20} className="animate-spin text-amber-200" />
                  <span>Waiting for Admin Approval ({ipCountdown}s)</span>
                </>
              ) : (
                <>
                  <Icon name="login" size={22} />
                  {employeeProfile ? `Login as ${employeeProfile.name}` : 'Login to Portal'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default EmployeeLogin
