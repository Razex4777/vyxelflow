export const getAuthRedirectUrl = () => {
    return window.location.hostname.includes('vyxelflow.com')
        ? 'https://www.vyxelflow.com'
        : 'http://localhost:5173';
};

export const getCanonicalOrigin = () => {
    return window.location.hostname.includes('vyxelflow.com')
        ? 'https://www.vyxelflow.com'
        : window.location.origin;
};
