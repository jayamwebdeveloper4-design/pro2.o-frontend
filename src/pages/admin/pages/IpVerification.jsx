import React, { useEffect, useState } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import Icon from "../../../components/Icon";
import { verifyIpToken, approvePendingIP, rejectPendingIP } from "../../../api/ipService";
import { useToast } from "../../../context/ToastContext";

const IpVerification = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const action = searchParams.get("action"); // 'approve' or 'reject' if passed directly

  const [status, setStatus] = useState("verifying"); // 'verifying', 'pending', 'success', 'rejected', 'error'
  const [message, setMessage] = useState("Processing IP authorization request...");
  const [ipData, setIpData] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    document.title = "IP Access Verification | Project Management";

    if (!token) {
      setStatus("error");
      setMessage("Missing verification token in the request link.");
      return;
    }

    const performVerification = async () => {
      try {
        const res = await verifyIpToken(token, action);
        if (res.success) {
          if (res.action === 'rejected' || action === 'reject') {
            setStatus("rejected");
            setMessage(res.message || "IP Address access request rejected.");
          } else if (res.action === 'approved' || action === 'approve') {
            setStatus("success");
            setMessage(res.message || "IP Address approved successfully!");
          } else {
            // Pending review - show decision options (Approve & Reject)
            setStatus("pending");
            setMessage(res.message || "Review IP authorization request details below:");
          }
          setIpData(res.ip);
        } else {
          setStatus("error");
          setMessage(res.message || "Verification failed.");
        }
      } catch (err) {
        console.error("Token verification error:", err);
        const errMsg = err.response?.data?.message || "This IP access request has already been processed (approved or rejected) or updated.";
        setStatus("error");
        setMessage(errMsg);
      }
    };

    performVerification();
  }, [token, action]);

  const handleApproveOnPage = async () => {
    try {
      setIsProcessing(true);
      let res;
      if (token) {
        res = await verifyIpToken(token, "approve");
      } else if (ipData?._id) {
        res = await approvePendingIP(ipData._id, { name: ipData.name });
      }

      if (res && res.success) {
        toast.success(`IP Address "${ipData?.ipAddress || res.ip?.ipAddress}" approved successfully!`);
        navigate("/admin/allowed-ips");
      }
    } catch (err) {
      console.error("Approve error:", err);
      toast.error(err.response?.data?.message || "Failed to approve IP");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRejectOnPage = async () => {
    try {
      setIsProcessing(true);
      let res;
      if (token) {
        res = await verifyIpToken(token, "reject");
      } else if (ipData?._id) {
        res = await rejectPendingIP(ipData._id);
      }

      if (res && res.success) {
        toast.success(`IP Address "${ipData?.ipAddress || res.ip?.ipAddress}" request rejected.`);
        navigate("/admin/allowed-ips");
      }
    } catch (err) {
      console.error("Reject error:", err);
      toast.error(err.response?.data?.message || "Failed to reject IP");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full max-w-[480px] mx-auto py-8 px-4">
      <div className="bg-white rounded-lg shadow-xl w-full border border-outline-variant/30 p-6 text-center space-y-5 overflow-hidden">
        {/* Loading State */}
        {status === "verifying" && (
          <div className="space-y-4 py-6">
            <div className="w-14 h-14 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto">
              <Icon name="hourglass_empty" size={30} className="animate-spin text-primary" />
            </div>
            <h2 className="text-xl font-bold text-on-surface">Processing IP Request...</h2>
            <p className="text-on-surface-variant text-sm">{message}</p>
          </div>
        )}

        {/* Pending Review State (Two Buttons: Approve & Reject) */}
        {status === "pending" && (
          <div className="space-y-5 py-2">
            <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto border border-blue-200">
              <Icon name="security" size={32} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-on-surface">IP Access Verification</h2>
              <p className="text-on-surface-variant text-xs mt-1">{message}</p>
            </div>

            {ipData && (
              <div className="bg-surface-container-low p-4 rounded-lg border border-outline-variant/30 text-left text-sm space-y-2 w-full">
                {ipData.employeeName && (
                  <div className="flex items-center justify-between border-b border-outline-variant/20 pb-2">
                    <span className="font-semibold text-on-surface-variant text-xs">Employee Name:</span>
                    {ipData.employeeId ? (
                      <a
                        href={`/admin/employees/${ipData.employeeId}`}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                          e.preventDefault();
                          navigate(`/admin/employees/${ipData.employeeId}`);
                        }}
                        className="font-bold text-on-surface hover:text-primary hover:underline transition-colors cursor-pointer text-sm"
                        title={`View ${ipData.employeeName}'s profile`}
                      >
                        {ipData.employeeName}
                      </a>
                    ) : (
                      <span className="font-bold text-on-surface text-sm">{ipData.employeeName}</span>
                    )}
                  </div>
                )}
                {ipData.employeeEmail && (
                  <div className="flex items-center justify-between border-b border-outline-variant/20 pb-2">
                    <span className="font-semibold text-on-surface-variant text-xs">Employee Email:</span>
                    <span className="text-primary font-medium text-xs">{ipData.employeeEmail}</span>
                  </div>
                )}
                <div className="flex items-center justify-between border-b border-outline-variant/20 pb-2">
                  <span className="font-semibold text-on-surface-variant text-xs">Attempted IP:</span>
                  <span className="font-mono text-primary font-bold text-sm bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {ipData.ipAddress}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-on-surface-variant text-xs">Label Name:</span>
                  <span className="text-on-surface font-medium text-xs">{ipData.name || "N/A"}</span>
                </div>
              </div>
            )}

            <p className="text-xs text-on-surface-variant/70">
              Please choose whether to approve or reject network access for this IP address.
            </p>

            {/* ONLY TWO DECISION BUTTONS */}
            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                onClick={handleApproveOnPage}
                disabled={isProcessing}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-primary hover:brightness-110 text-white font-bold text-sm rounded-lg shadow-md shadow-primary/20 transition-all cursor-pointer disabled:opacity-50"
              >
                <Icon name="check" size={18} />
                <span>Approve & Allow IP</span>
              </button>

              <button
                onClick={handleRejectOnPage}
                disabled={isProcessing}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm rounded-lg shadow-md shadow-rose-600/20 transition-all cursor-pointer disabled:opacity-50"
              >
                <Icon name="close" size={18} />
                <span>Reject Request</span>
              </button>
            </div>
          </div>
        )}

        {/* Approved Success State */}
        {status === "success" && (
          <div className="space-y-5 py-2">
            <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-200">
              <Icon name="check_circle" size={32} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-on-surface">IP Approved & Allowed!</h2>
              <p className="text-on-surface-variant text-sm mt-1">{message}</p>
            </div>

            {ipData && (
              <div className="bg-surface-container-low p-4 rounded-lg border border-outline-variant/30 text-left text-sm space-y-2 w-full">
                <div className="flex items-center justify-between border-b border-outline-variant/20 pb-2">
                  <span className="font-semibold text-on-surface-variant">IP Address:</span>
                  <span className="font-mono text-primary font-bold text-sm">{ipData.ipAddress}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-on-surface-variant">Name / Label:</span>
                  <span className="text-on-surface font-medium text-xs">{ipData.name || "N/A"}</span>
                </div>
                {ipData.employeeName && (
                  <div className="flex flex-col pt-1.5 border-t border-outline-variant/20">
                    <span className="font-semibold text-on-surface-variant text-xs">Requested By:</span>
                    <span className="text-on-surface text-xs font-medium">
                      {ipData.employeeId ? (
                        <a
                          href={`/admin/employees/${ipData.employeeId}`}
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                            e.preventDefault();
                            navigate(`/admin/employees/${ipData.employeeId}`);
                          }}
                          className="font-bold text-on-surface hover:text-primary hover:underline transition-colors cursor-pointer inline-block mr-1"
                          title={`View ${ipData.employeeName}'s profile`}
                        >
                          {ipData.employeeName}
                        </a>
                      ) : (
                        <span className="font-bold mr-1">{ipData.employeeName}</span>
                      )}
                      ({ipData.employeeEmail})
                    </span>
                  </div>
                )}
              </div>
            )}

            <p className="text-xs text-on-surface-variant/70">
              The employee can now successfully log in from this network IP address.
            </p>

            <div className="pt-2">
              <Link
                to="/admin/allowed-ips"
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-primary text-white font-bold text-label-md rounded-lg shadow-lg shadow-primary/20 hover:scale-[1.01] active:scale-[0.98] transition-all cursor-pointer"
              >
                <Icon name="security" size={18} />
                <span>Go to Allowed IPs</span>
              </Link>
            </div>
          </div>
        )}

        {/* Rejected State */}
        {status === "rejected" && (
          <div className="space-y-5 py-2">
            <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto border border-rose-200">
              <Icon name="cancel" size={32} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-on-surface">IP Access Request Rejected</h2>
              <p className="text-on-surface-variant text-sm mt-1">{message}</p>
            </div>

            {ipData && (
              <div className="bg-surface-container-low p-4 rounded-lg border border-outline-variant/30 text-left text-sm space-y-2 w-full">
                <div className="flex items-center justify-between border-b border-outline-variant/20 pb-2">
                  <span className="font-semibold text-on-surface-variant">IP Address:</span>
                  <span className="font-mono text-rose-600 font-bold text-sm">{ipData.ipAddress}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-on-surface-variant">Status:</span>
                  <span className="text-rose-600 font-bold text-xs uppercase">Rejected</span>
                </div>
              </div>
            )}

            <p className="text-xs text-on-surface-variant/70">
              Logins from this network IP address will remain blocked.
            </p>

            <div className="pt-2">
              <Link
                to="/admin/allowed-ips"
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-primary text-white font-bold text-label-md rounded-lg shadow-lg shadow-primary/20 hover:scale-[1.01] active:scale-[0.98] transition-all cursor-pointer"
              >
                <Icon name="security" size={18} />
                <span>Go to Allowed IPs</span>
              </Link>
            </div>
          </div>
        )}

        {/* Already Processed / Error State */}
        {status === "error" && (
          <div className="space-y-5 py-2">
            <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto border border-amber-200">
              <Icon name="info" size={32} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-on-surface">Request Already Processed</h2>
              <p className="text-on-surface-variant text-sm mt-1">{message}</p>
            </div>

            <div className="pt-2">
              <Link
                to="/admin/allowed-ips"
                className="w-full px-6 py-2.5 bg-primary text-white font-bold text-label-md rounded-lg shadow-lg shadow-primary/20 hover:scale-[1.01] active:scale-[0.98] transition-all cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Icon name="security" size={18} />
                <span>Open Allowed IPs List</span>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default IpVerification;
