
export const handleCommand = (req , res ) => {
    const rawCommand = req.body.command || ""; 
    const cmd = rawCommand.toLowerCase().trim(); 

    if(!cmd){
        return res.status(400).json({
            reply: "please enter a commant", 
            action: 'NONE', 
        })
    }

    if(cmd == 'open youtube'){
        return res.json({
            reply: 'Opening Youtube sir.', 
            action: 'OPEN_URL', 
            url: 'https://www.youtube.com', 
        })
    }

    if(cmd.startsWith('youtube ')){
        const query = cmd.replace('youtube ', '').trim(); 
        return res.json({
            reply: `Searching YouTube for "${query}".`,
            action: 'OPEN_URL',
            url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
        });
    }

    if (cmd.startsWith('google ')) {
        const query = cmd.replace('google ', '').trim();
        return res.json({
            reply: `Searching Google for "${query}".`,
            action: 'OPEN_URL',
            url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
        });
    }

    if (cmd.includes('time')) {
        return res.json({
            reply: `It is currently ${new Date().toLocaleTimeString()}.`,
            action: 'NONE',
        });
    }

    return res.json({
        reply: `I don't know how to "${rawCommand}" yet.`,
        action: 'NONE',
    });


}