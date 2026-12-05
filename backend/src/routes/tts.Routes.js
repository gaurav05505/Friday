import express from 'express'
import {speakText} from '../controller/ttsController.js'


const router = express.Router(); 

router.post('/speak' , speakText); 
export default router; 