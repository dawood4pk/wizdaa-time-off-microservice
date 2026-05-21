const RequestStatus = Object.freeze({
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED'
});

const ACTIVE_REQUEST_STATUSES = [RequestStatus.PENDING, RequestStatus.APPROVED];

module.exports = {
  RequestStatus,
  ACTIVE_REQUEST_STATUSES
};
