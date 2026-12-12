import React from 'react';
import { useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Icon from './Icon';
import { useFrequentlyAccessed } from '../context/FrequentlyAccessedContext';

const FrequentlyAccessedStar = ({
  name,
  title,
  path,
  icon = 'star',
  size = 20,
  className = '',
  showLabel = false,
}) => {
  const user = useSelector((state) => state.auth?.user);
  const isAdmin = user?.role === 'admin' || user?.role === 'subadmin';

  if (!isAdmin) return null;

  const location = useLocation();
  const { isFrequentlyAccessed, toggleFrequentlyAccessed } = useFrequentlyAccessed();

  const resolvedPath = path || location.pathname;
  const resolvedName = name || title || (document.title ? document.title.split('|')[0].trim() : 'Current Page');

  const isFavorite = isFrequentlyAccessed(resolvedPath);

  const handleClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFrequentlyAccessed({
      name: resolvedName,
      path: resolvedPath,
      icon,
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      title={isFavorite ? `Remove "${resolvedName}" from Frequently Accessed` : `Add "${resolvedName}" to Frequently Accessed`}
      aria-label={isFavorite ? `Remove "${resolvedName}" from Frequently Accessed` : `Add "${resolvedName}" to Frequently Accessed`}
      className={`inline-flex items-center gap-1.5 p-1.5 rounded-lg transition-all cursor-pointer group select-none active:scale-90 ${
        isFavorite
          ? 'text-amber-500 hover:text-amber-600 hover:bg-amber-50'
          : 'text-on-surface-variant/40 hover:text-amber-500 hover:bg-surface-container'
      } ${className}`}
    >
      <Icon
        name={isFavorite ? 'star' : 'star_border'}
        size={size}
        className={`transition-all duration-200 group-hover:scale-110 ${
          isFavorite ? 'drop-shadow-[0_1px_4px_rgba(245,158,11,0.4)]' : ''
        }`}
      />
      {showLabel && (
        <span className="text-xs font-semibold">
          {isFavorite ? 'Frequently Accessed' : 'Add to Frequently'}
        </span>
      )}
    </button>
  );
};

export default FrequentlyAccessedStar;