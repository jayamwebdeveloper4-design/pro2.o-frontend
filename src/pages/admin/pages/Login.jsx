import Icon from '../../../components/Icon';
import { useState, useEffect } from 'react'

import { useDispatch } from 'react-redux'

import { useToast } from '../../../context/ToastContext'

import { loginAdmin, sendAdminOtp } from '../../../api/adminService'

import { setUser } from '../../../store/slices/authSlice'


function AdminLogin({ onLoginSuccess, onSwitchPortal }) {
  useEffect(() => {
    document.title = 'Admin Login | Jayam Web Solutions';
  }, []);
  const toast = useToast()
  const dispatch = useDispatch()
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [step, setStep] = useState('email') // 'email' or 'otp'
  const [timer, setTimer] = useState(0)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    let interval = null
    if (timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1)
      }, 1000)
    }
    return () => {
      if (interval) clearInterval(interval)
    }
  }, [timer])

  const handleSendOtp = async (e) => {
    e.preventDefault()

    if (!email) {
      toast.error('Please enter your email.')
      return
    }

    setIsLoading(true)
    try {
      await sendAdminOtp({ email })
      toast.success('OTP sent successfully to your email.')
      setStep('otp')
      setTimer(60) // 1-minute countdown
    } catch (error) {
      const message =
        error.response?.data?.message ||
        error.message ||
        'Failed to send OTP.'
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleResendOtp = async () => {
    if (timer > 0) return

    setIsLoading(true)
    try {
      await sendAdminOtp({ email })
      toast.success('OTP resent successfully.')
      setTimer(60)
      setOtp('') // clear previous OTP input
    } catch (error) {
      const message =
        error.response?.data?.message ||
        error.message ||
        'Failed to resend OTP.'
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleVerifyAndLogin = async (e) => {
    e.preventDefault()

    if (!otp) {
      toast.error('Please enter the OTP.')
      return
    }

    setIsLoading(true)
    try {
      const data = await loginAdmin({ email, otp })
      sessionStorage.removeItem("todo_login_popup_shown");
      if (data && data.token) {
        localStorage.setItem('pm_admin_token', data.token);
      }
      dispatch(setUser({ user: data.admin, role: 'admin' }))
      toast.success('Admin login successful!')
      if (onLoginSuccess) onLoginSuccess()
    } catch (error) {
      const message =
        error.response?.data?.message ||
        error.message ||
        'Invalid OTP.'
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="w-full max-w-[480px] mx-auto relative z-10 transition-all duration-300">
      {/* Main Login Card */}
      <div className="login-card bg-surface-container-lowest transition-all duration-300 transform hover:translate-y-[-2px] rounded-2xl shadow-lg border border-surface-container-highest/20 overflow-hidden">
        {/* Welcome Section */}
        <div className="py-4 px-6 flex items-center justify-between gap-4 bg-gradient-to-br from-primary/5 via-transparent to-transparent border-b border-surface-container-highest/30">
          <div className="flex-shrink-0">
            <div className="flex-shrink-0 w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-sm select-none transition-all duration-300 hover:scale-105">
              <Icon name="admin_panel_settings" size={36} />
            </div>
          </div>
          <div className="text-right">
            <h2 className="text-[#2c364a] font-bold text-[20px] tracking-tight">Admin Login</h2>
            <p className="text-[#545f73] text-xs font-medium mt-1">Jayam Project Management</p>
          </div>
        </div>

        {/* Portal Inputs */}
        <div className="p-6">
          {step === 'email' ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              {/* Email Input */}
              <div className="space-y-1.5">
                <div className="flex justify-left items-center">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="admin-email">
                    Admin Email
                  </label>
                </div>
                <div className="relative">
                  <Icon name="mail" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-tertiary/70" />
                  <input
                    id="admin-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-[40px] pr-4 py-2 bg-[#eef4ff] border border-transparent rounded-lg font-medium text-[#191c1e] text-sm focus:border-primary/40 focus:ring-4 focus:ring-primary/15 focus:outline-none transition-all placeholder-tertiary/50"
                    placeholder="admin@jayamweb.com"
                    required
                  />
                </div>
              </div>

              {/* Get OTP Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-[12px] px-6 text-on-primary font-bold rounded-lg shadow-sm hover:brightness-110 active:scale-[0.98] transition-all bg-primary flex items-center justify-center gap-1 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Sending OTP...
                  </>
                ) : (
                  <>
                    <Icon name="send" size={20} />
                    Send OTP
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyAndLogin} className="space-y-4">
              <div className="bg-primary/5 border border-primary/10 rounded-lg p-2 text-xs text-[#4b5563] text-center font-medium">
                OTP sent to <span className="text-[#2c364a] font-semibold">{email}</span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setOtp('');
                  }}
                  className="block mx-auto mt-xs text-primary hover:underline font-bold"
                >
                  Change Email
                </button>
              </div>

              {/* OTP Input */}
              <div className="space-y-xs">
                <div className="flex justify-between items-center">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="admin-otp">
                    Enter OTP
                  </label>
                  {timer > 0 ? (
                    <span className="text-xs text-tertiary font-medium bg-surface-container-high px-2 py-[2px] rounded-full">
                      Resend in {timer}s
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      disabled={isLoading}
                      className="text-xs text-primary hover:underline font-bold disabled:opacity-50"
                    >
                      Resend OTP
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Icon name="pin" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-tertiary/70" />
                  <input
                    id="admin-otp"
                    type="text"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    className="w-full pl-[40px] pr-4 py-2 bg-[#eef4ff] border border-transparent rounded-lg font-medium text-[#191c1e] text-sm focus:border-primary/40 focus:ring-4 focus:ring-primary/15 focus:outline-none transition-all placeholder-tertiary/50 tracking-[0.25em] text-center text-lg"
                    placeholder="••••••"
                    required
                  />
                </div>
              </div>

              {/* Verify OTP Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-[12px] px-6 text-on-primary font-bold rounded-lg shadow-sm hover:brightness-110 active:scale-[0.98] transition-all bg-primary flex items-center justify-center gap-1 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Verifying OTP...
                  </>
                ) : (
                  <>
                    <Icon name="verified_user" size={20} />
                    Verify & Login
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

export default AdminLogin
