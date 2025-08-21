function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    // Validasi parameter
    if (!allowedRoles || allowedRoles.length === 0) {
      console.error('authorizeRoles: No roles provided');
      return res.status(500).json({ message: 'Internal server error: no roles configured' });
    }
    
    // Validasi bahwa semua parameter adalah string
    for (let i = 0; i < allowedRoles.length; i++) {
      if (typeof allowedRoles[i] !== 'string') {
        console.error('authorizeRoles: Invalid role parameter:', allowedRoles[i], 'at index:', i);
        return res.status(500).json({ message: 'Internal server error: invalid role configuration' });
      }
    }
    
    let userRole = req.user?.role;
    
    // Validasi user role
    if (!userRole || typeof userRole !== 'string') {
      console.error('authorizeRoles: Invalid user role:', userRole);
      return res.status(403).json({ message: 'Forbidden: invalid user role' });
    }
    
    userRole = userRole.toLowerCase();
    
    // Mapping 'pemilik' ke 'owner' agar kompatibel
    if (userRole === 'pemilik') userRole = 'owner';
    
    const allowed = allowedRoles.map(r => r.toLowerCase());
    
    if (!allowed.includes(userRole)) {
      console.log(`authorizeRoles: User role '${userRole}' not in allowed roles: [${allowed.join(', ')}]`);
      return res.status(403).json({ message: 'Forbidden: insufficient role' });
    }
    
    console.log(`authorizeRoles: Access granted for role '${userRole}'`);
    next();
  };
}

module.exports = authorizeRoles; 