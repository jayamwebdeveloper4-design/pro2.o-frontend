export const formatDisplayDate = (dateVal) => {
  if (!dateVal) return "";

  let dateObj;
  if (typeof dateVal === "number") {
    dateObj = new Date(dateVal);
  } else {
    const str = String(dateVal).trim();
    if (!str) return "";

    // All-digits timestamp
    if (/^\d+$/.test(str)) {
      dateObj = new Date(Number(str));
    } else {
      // YYYY-MM-DD
      if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
        const [y, m, d] = str.split("-");
        return `${d}-${m}-${y}`;
      }

      // DD-MM-YYYY
      if (/^\d{2}-\d{2}-\d{4}$/.test(str)) {
        return str;
      }

      dateObj = new Date(str);
    }
  }

  if (dateObj && !isNaN(dateObj.getTime())) {
    const d = String(dateObj.getDate()).padStart(2, "0");
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const y = dateObj.getFullYear();

    let hours = dateObj.getHours();
    const minutes = String(dateObj.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    hours = hours ? hours : 12;

    return `${d}-${m}-${y} ${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
  }

  return String(dateVal);
};

export const formatDateOnly = (dateVal) => {
  if (!dateVal) return "";

  let dateObj;
  if (typeof dateVal === "number") {
    dateObj = new Date(dateVal);
  } else {
    const str = String(dateVal).trim();
    if (!str) return "";

    // All-digits timestamp
    if (/^\d+$/.test(str)) {
      dateObj = new Date(Number(str));
    } else {
      // YYYY-MM-DD (possibly followed by space or T and time)
      const datePart = str.split(/[T ]/)[0];
      if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
        const [y, m, d] = datePart.split("-");
        return `${d}-${m}-${y}`;
      }

      if (/^\d{2}-\d{2}-\d{4}$/.test(datePart)) {
        return datePart;
      }

      dateObj = new Date(str);
    }
  }

  if (dateObj && !isNaN(dateObj.getTime())) {
    const d = String(dateObj.getDate()).padStart(2, "0");
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const y = dateObj.getFullYear();
    return `${d}-${m}-${y}`;
  }

  return String(dateVal);
};

export const formatTimeOnly = (dateVal) => {
  if (!dateVal) return "";

  const str = String(dateVal).trim();
  if (!str) return "";

  if (str.toUpperCase().includes("AM") || str.toUpperCase().includes("PM")) {
    return str;
  }
  // Handle "HH:mm" or "HH:mm:ss"
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(str)) {
    const parts = str.split(":");
    let hours = parseInt(parts[0], 10);
    const minutes = parts[1];
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    hours = hours ? hours : 12;
    return `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
  }

  const dateObj = new Date(str);

  if (!isNaN(dateObj.getTime())) {
    let hours = dateObj.getHours();
    const minutes = String(dateObj.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    hours = hours ? hours : 12;
    return `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
  }

  return str;
};

export const isSameDayStr = (d1Str, d2Str) => {
  if (!d1Str || !d2Str) return false;
  const clean1 = String(d1Str).trim().split('T')[0];
  const clean2 = String(d2Str).trim().split('T')[0];
  if (clean1 === clean2) return true;

  const normalize = (str) => {
    if (str.includes('-')) {
      const parts = str.split('-');
      if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
      if (parts[2].length === 4) return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
    return str;
  };
  return normalize(clean1) === normalize(clean2);
};

