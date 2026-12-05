import { Router } from 'express';
import {
  getMessages,
  createMessage,
  updateMessage,
  deleteMessage,
} from '../controllers/messageController.js';
import { aiChatReply } from '../controllers/aiController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', protect, getMessages);
router.post('/', protect, createMessage);
router.post('/ask', protect, aiChatReply);
router.put('/:id', protect, updateMessage);
router.delete('/:id', protect, deleteMessage);

export default router;
