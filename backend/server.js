import express from 'express'
import app from '../backend/src/app.js'


const PORT = 3000 

app.listen(PORT , ()=>{
    console.log('http://localhost:3000');
})
