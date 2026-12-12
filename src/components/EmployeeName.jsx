import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon';
import { getEmployees } from '../api/employeeService';

// ── Global In-Memory Cache for Employees Lookup ─────────────────────────────
let employeesCache = null;
let fetchPromise = null;
const cacheListeners = new Set();

export const setEmployeesCache = (employees) => {
  if (Array.isArray(employees)) {
    employeesCache = employees;
    cacheListeners.forEach((listener) => listener(employees));
  }
};

export const getCachedEmployees = () => employeesCache;

const fetchAndCacheEmployees = async () => {
  if (employeesCache) return employeesCache;
  if (fetchPromise) return fetchPromise;

  fetchPromise = getEmployees()
    .then((res) => {
      let list = [];
      if (res && Array.isArray(res.employees)) {
        list = res.employees;
      } else if (res && Array.isArray(res.data)) {
        list = res.data;
      } else if (Array.isArray(res)) {
        list = res;
      }
      employeesCache = list;
      cacheListeners.forEach((listener) => listener(list));
      return list;
    })
    .catch((err) => {
      console.error('Failed to load employees for EmployeeName lookup:', err);
      return [];
    })
    .finally(() => {
      fetchPromise = null;
    });

  return fetchPromise;
};

// ── Helper: Resolve Image URL ───────────────────────────────────────────────
const backendBase = (
  import.meta.env.VITE_IMAGE_URL
).replace('/projectManagement/api', '');

const resolvePhotoUrl = (pathStr) => {
  if (!pathStr) return '';
  if (pathStr.startsWith('http://') || pathStr.startsWith('https://') || pathStr.startsWith('data:')) {
    return pathStr;
  }
  return `${backendBase}${pathStr.startsWith('/') ? '' : '/'}${pathStr}`;
};

// ── Single Employee Link Component ──────────────────────────────────────────
const SingleEmployeeLink = ({
  id,
  name,
  photo,
  employee,
  employeesList,
  variant = 'link',
  showAvatar = false,
  showIcon = false,
  avatarSize = 22,
  className = '',
  linkClassName = '',
  target = '_self',
  rel,
  stopPropagation = true,
  onClick,
  fallback = <span className="text-on-surface-variant/40 italic">Unassigned</span>,
  title,
}) => {
  const navigate = useNavigate();
  const [cachedList, setCachedList] = useState(employeesCache || []);

  useEffect(() => {
    if (!employeesCache && !employeesList) {
      fetchAndCacheEmployees();
    }
    const handleUpdate = (updated) => setCachedList(updated);
    cacheListeners.add(handleUpdate);
    return () => {
      cacheListeners.delete(handleUpdate);
    };
  }, [employeesList]);

  // Combine provided list with global cache
  const allEmployees = employeesList || cachedList || [];

  // Determine raw name and ID
  let rawName = name;
  let rawId = id;
  let rawPhoto = photo;

  if (employee && typeof employee === 'object') {
    rawId = employee._id || employee.id || employee.employeeId || rawId;
    rawName = employee.name || employee.employeeName || employee.developer || rawName;
    rawPhoto = employee.photo || employee.employeePhoto || employee.avatar || rawPhoto;
  }

  // If rawName is a MongoDB 24-hex ObjectId, treat it as rawId if rawId is missing
  if (typeof rawName === 'string' && /^[0-9a-fA-F]{24}$/.test(rawName.trim()) && !rawId) {
    rawId = rawName.trim();
    rawName = '';
  }

  // Lookup matching employee from employee list if needed
  const matchedEmp = useMemo(() => {
    if (!allEmployees || allEmployees.length === 0) return null;

    if (rawId) {
      const match = allEmployees.find(
        (e) => String(e._id || e.id || e.employeeId) === String(rawId)
      );
      if (match) return match;
    }

    if (rawName && typeof rawName === 'string') {
      const cleanName = rawName.trim().toLowerCase();
      return allEmployees.find((e) => {
        const empName = (e.name || e.employeeName || '').trim().toLowerCase();
        return empName === cleanName;
      });
    }

    return null;
  }, [allEmployees, rawId, rawName]);

  const resolvedId = rawId || (matchedEmp ? matchedEmp._id || matchedEmp.id || matchedEmp.employeeId : null);
  const resolvedName =
    (rawName && typeof rawName === 'string' && rawName.trim()) ||
    (matchedEmp && (matchedEmp.name || matchedEmp.employeeName)) ||
    (resolvedId ? `Employee (${String(resolvedId).slice(-4)})` : '');

  const resolvedPhoto = rawPhoto || (matchedEmp ? matchedEmp.photo || matchedEmp.employeePhoto : '');

  // If nothing could be resolved, render fallback
  if (!resolvedName && !resolvedId) {
    return <>{fallback}</>;
  }

  const profileUrl = resolvedId ? `/admin/employees/${resolvedId}` : '#';
  const defaultTitle = title || (resolvedName ? `View ${resolvedName}'s profile` : 'View employee profile');

  const handleClick = (e) => {
    if (stopPropagation) {
      e.stopPropagation();
    }

    if (onClick) {
      onClick(e, { id: resolvedId, name: resolvedName, employee: matchedEmp || employee });
    }

    // If ID exists and user performed standard primary click without modifier keys
    if (resolvedId && target === '_self') {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return; // Allow native browser behavior for new tabs/windows
      }
      e.preventDefault();
      navigate(profileUrl);
    } else if (!resolvedId) {
      e.preventDefault();
    }
  };

  // Base styling variants
  let variantStyles = '';
  if (variant === 'badge' || variant === 'chip') {
    variantStyles =
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold text-on-surface bg-surface-container hover:bg-primary hover:text-white border border-outline-variant/30 hover:border-primary transition-all shadow-xs group/emp';
  } else if (variant === 'pill') {
    variantStyles =
      'inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold text-on-surface bg-surface-container-high hover:bg-primary/15 hover:text-primary transition-all border border-outline-variant/30 group/emp';
  } else if (variant === 'text') {
    variantStyles =
      'font-bold text-on-surface hover:text-primary hover:underline transition-colors inline-flex items-center gap-1 group/emp';
  } else {
    // Default: 'link' (Black text, color only on hover)
    variantStyles =
      'font-bold text-on-surface hover:text-primary hover:underline transition-colors inline-flex items-center gap-1.5 cursor-pointer group/emp';
  }

  const finalRel = rel || (target === '_blank' ? 'noopener noreferrer' : undefined);

  return (
    <a
      href={resolvedId ? profileUrl : undefined}
      onClick={handleClick}
      target={target}
      rel={finalRel}
      title={defaultTitle}
      aria-label={defaultTitle}
      className={`select-none ${variantStyles} ${!resolvedId ? 'cursor-default pointer-events-none opacity-85' : 'cursor-pointer'} ${className} ${linkClassName}`}
    >
      {/* Avatar / Photo */}
      {showAvatar && (
        <span className="inline-flex items-center justify-center flex-shrink-0">
          {resolvedPhoto ? (
            <img
              src={resolvePhotoUrl(resolvedPhoto)}
              alt={resolvedName}
              style={{ width: avatarSize, height: avatarSize }}
              className="rounded-full object-cover border border-outline-variant/30 group-hover/emp:scale-105 transition-transform"
              onError={(e) => {
                e.target.style.display = 'none';
                if (e.target.nextSibling) {
                  e.target.nextSibling.style.display = 'flex';
                }
              }}
            />
          ) : null}
          <span
            style={{
              width: avatarSize,
              height: avatarSize,
              display: resolvedPhoto ? 'none' : 'flex',
            }}
            className="rounded-full bg-primary/15 text-primary text-[10px] font-bold items-center justify-center border border-primary/25"
          >
            {resolvedName ? resolvedName.charAt(0).toUpperCase() : 'E'}
          </span>
        </span>
      )}

      {/* Optional Leading Icon */}
      {showIcon && !showAvatar && (
        <Icon
          name="person"
          size={14}
          className="text-on-surface-variant group-hover/emp:text-primary flex-shrink-0 transition-colors"
        />
      )}

      {/* Employee Name */}
      <span className="truncate">{resolvedName}</span>
    </a>
  );
};

// ── Main EmployeeName Component ─────────────────────────────────────────────
// Supports single name, comma-separated names string ("Alice, Bob"), or array of names/objects
const EmployeeName = (props) => {
  const { name, separator = ', ', containerClassName = 'inline-flex flex-wrap items-center gap-1.5' } = props;

  // If name is an array of items (names or objects)
  if (Array.isArray(name)) {
    if (name.length === 0) {
      return <>{props.fallback || <span className="text-on-surface-variant/40 italic">Unassigned</span>}</>;
    }
    return (
      <span className={containerClassName}>
        {name.map((item, index) => {
          const itemProps = typeof item === 'object' && item !== null ? { ...props, ...item } : { ...props, name: item };
          return (
            <React.Fragment key={index}>
              <SingleEmployeeLink {...itemProps} />
              {index < name.length - 1 && separator && (
                <span className="text-on-surface-variant/50 select-none">{separator}</span>
              )}
            </React.Fragment>
          );
        })}
      </span>
    );
  }

  // If name is a string with comma-separated values (e.g. "Dev 1, Dev 2")
  if (typeof name === 'string' && name.includes(',')) {
    const parts = name.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 1) {
      return (
        <span className={containerClassName}>
          {parts.map((singleName, index) => (
            <React.Fragment key={index}>
              <SingleEmployeeLink {...props} name={singleName} id={undefined} />
              {index < parts.length - 1 && separator && (
                <span className="text-on-surface-variant/50 select-none">{separator}</span>
              )}
            </React.Fragment>
          ))}
        </span>
      );
    }
  }

  // Single employee rendering
  return <SingleEmployeeLink {...props} />;
};

export default React.memo(EmployeeName);
