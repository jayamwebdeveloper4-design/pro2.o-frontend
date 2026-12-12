import { createSlice } from '@reduxjs/toolkit';

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,         // holds admin or employee details
    role: null,         // 'admin' or 'employee'
    isLoading: false,
    isInitialized: false,
  },
  reducers: {
    setUser: (state, action) => {
      state.user = action.payload.user;
      state.role = action.payload.role;
      state.isInitialized = true;
      state.isLoading = false;
      if (action.payload.role === 'employee' && (action.payload.user?._id || action.payload.user?.id)) {
        localStorage.setItem('lastEmployeeId', action.payload.user._id || action.payload.user.id);
      }
    },
    clearUser: (state) => {
      state.user = null;
      state.role = null;
      state.isInitialized = true;
      state.isLoading = false;
    },
    setLoading: (state, action) => {
      state.isLoading = action.payload;
    },
    setInitialized: (state, action) => {
      state.isInitialized = action.payload;
    }
  },
});

export const { setUser, clearUser, setLoading, setInitialized } = authSlice.actions;
export default authSlice.reducer;
