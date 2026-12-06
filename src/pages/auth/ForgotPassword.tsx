/**
 * ForgotPassword page — redirects to Login which now handles
 * the full reset flow inline without a page transition.
 */
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const ForgotPassword = () => {
  const navigate = useNavigate();
  useEffect(() => {
    // The forgot-password flow is now embedded in the Login page.
    // Redirect anyone who lands here directly.
    navigate('/login', { replace: true });
  }, [navigate]);
  return null;
};

export default ForgotPassword;
