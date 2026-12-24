/**
 * Sign-in routes. Everything runs on Supabase Auth (see ./live/LiveAuth.tsx):
 * customers use email and password, staff use their Staff ID.
 */
import { Navigate } from 'react-router-dom';
import { AuthCallback, CompleteProfile, LiveLogin, LiveRecover, LiveResetPassword, LiveSignup, StaffLogin } from './live/LiveAuth';

export const Login = LiveLogin;
export const Signup = LiveSignup;
export const Recover = LiveRecover;
export const ResetPassword = LiveResetPassword;
/** Old /verify links (from the earlier code-based sign-in) go to the login page. */
export const VerifyOtp = () => <Navigate to="/login" replace />;
export { AuthCallback, CompleteProfile, StaffLogin };
