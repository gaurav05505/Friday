import express from 'express'
import {handleCommand} from '../controller/command.Controller.js'


const router = express.Router(); 

router.post('/command' , handleCommand); 

export default router;  

