const express = require('express');
const router = express.Router();
const Community = require('../models/Community');
const JoinRequest = require('../models/JoinRequest');
const authMiddleware = require('../middleware/authMiddleware');

// 🔹 Get communities filtered by city (only approved ones)
router.get('/', async (req, res) => {
  const { city } = req.query;
  let filter = { approved: true }; // only approved communities
  if (city) filter.city = city;

  try {
    const communities = await Community.find(filter).populate('admin', 'username city');
    res.json(communities);
  } catch (err) {
    console.error('Error fetching communities:', err);
    res.status(500).json({ error: 'Server error fetching communities' });
  }
});


// 🔹 Directly add community (bypass approval) - for testing/demo
router.post('/add', async (req, res) => {
  try {
    const { name, city, interest, description } = req.body;
    if (!name || !city) {
      return res.status(400).json({ error: 'Name and city are required' });
    }

    const community = new Community({
      name,
      city,
      interest: interest || 'General',
      description: description || '',
      approved: true // direct approve
    });

    await community.save();
    res.json({ message: 'Community created successfully', community });
  } catch (err) {
    console.error('Error adding community:', err);
    res.status(500).json({ error: 'Server error while adding community' });
  }
});


// 🔹 Request to join a community
router.post('/:communityId/join', authMiddleware, async (req, res) => {
  const communityId = req.params.communityId;
  const userId = req.user._id;

  const community = await Community.findById(communityId);
  if (!community) return res.status(404).json({ error: 'Community not found' });

  if (community.members.includes(userId)) {
    return res.status(400).json({ error: 'Already a member' });
  }

  const existingRequest = await JoinRequest.findOne({ user: userId, community: communityId, status: 'pending' });
  if (existingRequest) return res.status(400).json({ error: 'Join request already pending' });

  const joinRequest = new JoinRequest({ user: userId, community: communityId });
  await joinRequest.save();

  community.joinRequests.push(joinRequest._id);
  await community.save();

  res.json({ message: 'Join request submitted' });
});


// 🔹 Admin approves/rejects join requests
router.post('/:communityId/join-requests/:requestId', authMiddleware, async (req, res) => {
  const { communityId, requestId } = req.params;
  const { action } = req.body; // approve/reject
  const userId = req.user._id;

  const community = await Community.findById(communityId);
  if (!community) return res.status(404).json({ error: 'Community not found' });

  if (community.admin.toString() !== userId.toString()) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  const joinRequest = await JoinRequest.findById(requestId);
  if (!joinRequest) return res.status(404).json({ error: 'Join request not found' });
  if (joinRequest.status !== 'pending') {
    return res.status(400).json({ error: 'Request already processed' });
  }

  if (action === 'approve') {
    joinRequest.status = 'approved';
    community.members.push(joinRequest.user);
  } else if (action === 'reject') {
    joinRequest.status = 'rejected';
  } else {
    return res.status(400).json({ error: 'Invalid action' });
  }

  joinRequest.reviewedAt = new Date();
  await joinRequest.save();
  await community.save();

  res.json({ message: `Request ${action}d` });
});


// 🔹 Request to create community (needs approval)
router.post('/create-request', authMiddleware, async (req, res) => {
  const { name, city, interest, description } = req.body;
  if (!name || !city || !interest) {
    return res.status(400).json({ error: 'Name, city, interest required' });
  }

  const newCommunity = new Community({
    name,
    city,
    interest,
    description,
    admin: req.user._id,
    members: [],
    joinRequests: [],
    approved: false, // pending
  });

  await newCommunity.save();
  res.json({ message: 'Community creation request submitted and pending approval' });
});


// 🔹 Global admin approves/rejects creation requests
router.get('/creation-requests', authMiddleware, async (req, res) => {
  if (!req.user.isAdmin) return res.status(403).json({ error: 'Not authorized' });

  const pendingRequests = await Community.find({ approved: false });
  res.json(pendingRequests);
});

router.post('/creation-requests/:communityId', authMiddleware, async (req, res) => {
  if (!req.user.isAdmin) return res.status(403).json({ error: 'Not authorized' });

  const { communityId } = req.params;
  const { action } = req.body;

  const community = await Community.findById(communityId);
  if (!community) return res.status(404).json({ error: 'Community not found' });

  if (action === 'approve') {
    community.approved = true;
    await community.save();
    res.json({ message: 'Community approved' });
  } else if (action === 'reject') {
    await Community.findByIdAndDelete(communityId);
    res.json({ message: 'Community rejected and deleted' });
  } else {
    res.status(400).json({ error: 'Invalid action' });
  }
});

module.exports = router;
