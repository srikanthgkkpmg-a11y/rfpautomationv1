import React from 'react';

const Disclaimer: React.FC = () => {
  return (
    <div style={{
      backgroundColor: '#fff3cd',
      color: '#856404',
      padding: '12px 20px',
      marginBottom: '24px',
      border: '1px solid #ffeeba',
      borderRadius: '8px',
      fontSize: '0.9rem',
      lineHeight: '1.5',
      textAlign: 'center'
    }}>
      <strong>Important Disclaimer:</strong> This application uses Artificial Intelligence to navigate plans. 
      The results generated may contain inaccuracies. Please review and verify all information against 
      official documentation before making any decisions.
    </div>
  );
};

export default Disclaimer;