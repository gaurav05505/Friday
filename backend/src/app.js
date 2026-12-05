import express from 'express'
import cors from 'cors';
import commandRoutes from '../src/routes/command.Routes.js'

const app = express(); 
app.use(cors());
app.use(express.json()); 

app.get('/' , (req , res) => {
    res.send('working....')
})

app.use('/api' , commandRoutes); 

export default app; 