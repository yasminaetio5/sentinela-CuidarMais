
const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use(express.static(path.join(__dirname, "../frontend")));

// ======================================
// BANCO DE DADOS
// ======================================

// No Render, configure DB_FILE=/var/data/db.json
const DB_FILE = process.env.DB_FILE || path.join(__dirname, "db.json");

function bancoInicial() {
    return {
        usuarios: [],
        pacientes: [],
        triagens: [],
        consultas: [],
        estoque: [],
        entradas: []
    };
}

function readDB() {
    if (!fs.existsSync(DB_FILE)) {
        const db = bancoInicial();
        writeDB(db);
        return db;
    }

    const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    const inicial = bancoInicial();

    Object.keys(inicial).forEach(chave => {
        if (!Array.isArray(db[chave])) {
            db[chave] = [];
        }
    });

    // Compatibilidade com usuários antigos cadastrados antes da criação de IDs.
    let usuariosAtualizados = false;
    db.usuarios.forEach((usuario, indice) => {
        if (usuario.id === undefined || usuario.id === null) {
            usuario.id = Date.now() + indice;
            usuariosAtualizados = true;
        }
    });
    if (usuariosAtualizados) writeDB(db);

    return db;
}

function writeDB(data) {
    const pasta = path.dirname(DB_FILE);

    if (!fs.existsSync(pasta)) {
        fs.mkdirSync(pasta, { recursive: true });
    }

    const temporario = DB_FILE + ".tmp";

    fs.writeFileSync(
        temporario,
        JSON.stringify(data, null, 2),
        "utf8"
    );

    fs.renameSync(temporario, DB_FILE);
}

// ======================================
// USUÁRIOS
// ======================================

app.delete("/usuarios/:id", (req, res) => {
    try {
        const db = readDB();
        const id = Number(req.params.id);
        const indice = db.usuarios.findIndex(u => Number(u.id) === id);

        if (indice === -1) {
            return res.status(404).json({ erro: "Usuário não encontrado." });
        }

        db.usuarios.splice(indice, 1);
        writeDB(db);
        return res.json({ mensagem: "Usuário excluído com sucesso." });
    } catch (erro) {
        console.error("Erro ao excluir usuário:", erro);
        return res.status(500).json({ erro: "Erro ao excluir usuário." });
    }
});

app.post("/usuarios", (req, res) => {
    try {
        const { usuario, senha, tipo } = req.body;

        if (!usuario || !senha || !tipo) {
            return res.status(400).json({
                erro: "Preencha todos os campos."
            });
        }

        if (!["atendimento", "triagem", "medico"].includes(tipo)) {
            return res.status(400).json({
                erro: "Setor inválido."
            });
        }

        const db = readDB();

        const existe = db.usuarios.some(u =>
            String(u.usuario || "").toLowerCase() ===
            usuario.trim().toLowerCase()
        );

        if (existe) {
            return res.status(409).json({
                erro: "Esse usuário já está cadastrado."
            });
        }

        const novoUsuario = {
            id: Date.now(),
            usuario: usuario.trim(),
            senha,
            tipo
        };

        db.usuarios.push(novoUsuario);
        writeDB(db);

        res.status(201).json({
            mensagem: "Usuário cadastrado com sucesso!",
            usuario: {
                id: novoUsuario.id,
                usuario: novoUsuario.usuario,
                tipo: novoUsuario.tipo
            }
        });

    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao salvar usuário." });
    }
});

app.get("/usuarios", (req, res) => {
    try {
        const db = readDB();

        res.json(db.usuarios.map(u => ({
            id: u.id,
            usuario: u.usuario,
            tipo: u.tipo
        })));

    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao carregar usuários." });
    }
});

app.post("/login", (req, res) => {
    try {
        const { usuario, senha } = req.body;
        const db = readDB();

        const user = db.usuarios.find(u =>
            u.usuario === usuario && u.senha === senha
        );

        if (!user) {
            return res.status(401).json({ erro: "Login inválido." });
        }

        res.json({
            id: user.id,
            usuario: user.usuario,
            tipo: user.tipo
        });

    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro interno no login." });
    }
});

// ======================================
// ATENDIMENTO
// ======================================

app.post("/atendimento", (req, res) => {
    try {
        const db = readDB();

        const paciente = {
            id: Date.now(),
            nome: req.body.nome,
            cpf: req.body.cpf,
            tipo: req.body.tipo,
            status: "triagem",
            createdAt: new Date().toISOString()
        };

        db.pacientes.push(paciente);
        writeDB(db);

        res.status(201).json(paciente);

    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao cadastrar paciente." });
    }
});

app.get("/pacientes", (req, res) => {
    try {
        const db = readDB();

        res.json(db.pacientes.filter(p => p.status === "triagem"));

    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao carregar pacientes." });
    }
});

// ======================================
// TRIAGEM
// ======================================

app.post("/triagem", (req, res) => {
    try {
        const db = readDB();

        let risco = req.body.risco;
        const temperatura = Number(req.body.temperatura);

        if (req.body.temperatura !== "" &&
            req.body.temperatura != null &&
            Number.isFinite(temperatura)) {

            if (temperatura >= 39) risco = "vermelho";
            else if (temperatura >= 38) risco = "amarelo";
        }

        if (!risco) risco = "verde";

        const triagem = {
            id: Date.now(),
            nome: req.body.nome,
            sintoma: req.body.sintoma,
            temperatura: req.body.temperatura,
            alergia: req.body.alergia,
            observacao: req.body.observacao,
            risco,
            status: "aguardando_medico",
            createdAt: new Date().toISOString()
        };

        db.triagens.push(triagem);
        writeDB(db);

        res.status(201).json(triagem);

    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao registrar triagem." });
    }
});

app.get("/triagens", (req, res) => {
    try {
        res.json(readDB().triagens);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao carregar triagens." });
    }
});

// ======================================
// MEDICAÇÕES
// ======================================

app.get("/lista-medicacoes", (req, res) => {
    res.json([
        "Dipirona",
        "Paracetamol",
        "Ibuprofeno",
        "Amoxicilina",
        "Azitromicina",
        "Loratadina",
        "Omeprazol",
        "Buscopan",
        "Dramin",
        "Soro fisiológico"
    ]);
});

// ======================================
// CONSULTAS
// ======================================

app.post("/consulta", (req, res) => {
    try {
        const db = readDB();

        const consulta = {
            id: Date.now(),
            paciente: req.body.paciente,
            diagnostico: req.body.diagnostico,
            medicacao: req.body.medicacao,
            obs: req.body.obs,
            createdAt: new Date().toISOString()
        };

        db.consultas.push(consulta);

        // Ao registrar a consulta, marca a triagem correspondente como atendida.
        const triagem = db.triagens.find(t =>
            String(t.nome || "").trim().toLowerCase() ===
            String(consulta.paciente || "").trim().toLowerCase() &&
            t.status !== "atendido"
        );
        if (triagem) triagem.status = "atendido";

        writeDB(db);

        res.status(201).json(consulta);

    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao salvar consulta." });
    }
});

app.get("/medicacoes", (req, res) => {
    try {
        res.json(readDB().consultas);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao carregar consultas." });
    }
});

// ======================================
// ALMOXARIFADO - ESTOQUE
// ======================================

// LISTAR ESTOQUE
app.get("/estoque", (req, res) => {
    try {
        const db = readDB();
        res.json(db.estoque);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao carregar estoque." });
    }
});

// CADASTRAR NOVO MEDICAMENTO / DAR ENTRADA
app.post("/entrada", (req, res) => {
    try {
        const { nome, quantidade, unidade, categoria } = req.body;

        const qtd = Number(quantidade);

        if (!nome || !Number.isInteger(qtd) || qtd <= 0) {
            return res.status(400).json({
                erro: "Informe um nome e uma quantidade válida."
            });
        }

        const db = readDB();

        const existente = db.estoque.find(m =>
            m.nome.toLowerCase() === nome.trim().toLowerCase() &&
            m.unidade === unidade
        );

        let medicamento;

        if (existente) {
            existente.quantidade += qtd;
            existente.categoria = categoria || existente.categoria;
            medicamento = existente;
        } else {
            medicamento = {
                id: Date.now(),
                nome: nome.trim(),
                quantidade: qtd,
                unidade: unidade || "unidades",
                categoria: categoria || "Geral"
            };

            db.estoque.push(medicamento);
        }

        const entrada = {
            id: Date.now() + 1,
            medicamentoId: medicamento.id,
            nome: medicamento.nome,
            quantidade: qtd,
            unidade: medicamento.unidade,
            tipo: "entrada",
            data: new Date().toISOString()
        };

        db.entradas.unshift(entrada);

        writeDB(db);

        res.status(201).json({
            message: "Entrada registrada com sucesso!",
            medicamento,
            entrada
        });

    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao registrar entrada." });
    }
});

// REPOR OU EDITAR QUANTIDADE
app.patch("/estoque/:id", (req, res) => {
    try {
        const db = readDB();
        const id = Number(req.params.id);
        const qtd = Number(req.body.quantidade);

        if (!Number.isInteger(qtd)) {
            return res.status(400).json({
                erro: "Quantidade inválida."
            });
        }

        const medicamento = db.estoque.find(m => m.id === id);

        if (!medicamento) {
            return res.status(404).json({
                erro: "Medicamento não encontrado."
            });
        }

        const novaQuantidade = medicamento.quantidade + qtd;

        if (novaQuantidade < 0) {
            return res.status(400).json({
                erro: "O estoque não pode ficar negativo."
            });
        }

        medicamento.quantidade = novaQuantidade;

        if (qtd > 0) {
            db.entradas.unshift({
                id: Date.now(),
                medicamentoId: medicamento.id,
                nome: medicamento.nome,
                quantidade: qtd,
                unidade: medicamento.unidade,
                tipo: "reposição",
                data: new Date().toISOString()
            });
        }

        writeDB(db);

        res.json({
            message: "Estoque atualizado com sucesso!",
            medicamento
        });

    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao atualizar estoque." });
    }
});

// REMOVER MEDICAMENTO
app.delete("/estoque/:id", (req, res) => {
    try {
        const db = readDB();
        const id = Number(req.params.id);

        const indice = db.estoque.findIndex(m => m.id === id);

        if (indice === -1) {
            return res.status(404).json({
                erro: "Medicamento não encontrado."
            });
        }

        const removido = db.estoque.splice(indice, 1)[0];

        writeDB(db);

        res.json({
            message: "Medicamento removido.",
            medicamento: removido
        });

    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao remover medicamento." });
    }
});

// HISTÓRICO DE ENTRADAS
app.get("/entradas", (req, res) => {
    try {
        res.json(readDB().entradas);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao carregar histórico." });
    }
});

// ======================================
// PAINEL DE CHAMADAS NA TV
// ======================================

let chamadaAtualTV = null;
let historicoTV = [];

app.post("/tv/chamar", (req, res) => {
    try {
        const { localTipo, localNumero, paciente } = req.body;

        if (!paciente || !String(paciente).trim()) {
            return res.status(400).json({
                erro: "O nome do paciente é obrigatório."
            });
        }

        const chamada = {
            id: Date.now(),
            localTipo: localTipo || "CONSULTÓRIO",
            localNumero: localNumero || "01",
            paciente: String(paciente).trim(),
            data: new Date().toISOString()
        };

        chamadaAtualTV = chamada;
        historicoTV.unshift(chamada);
        historicoTV = historicoTV.slice(0, 4);

        res.json({
            sucesso: true,
            mensagem: "Paciente chamado na TV!",
            chamada
        });

    } catch (erro) {
        console.error(erro);
        res.status(500).json({
            erro: "Não foi possível chamar o paciente."
        });
    }
});

app.get("/tv/chamada", (req, res) => {
    res.json({
        chamada: chamadaAtualTV,
        historico: historicoTV
    });
});

// ======================================
app.get("/health", (req, res) => {
    res.json({ status: "ok", sistema: "Sentinela" });
});

// INICIALIZAÇÃO
// ======================================

// Render executa este arquivo diretamente. A Vercel importa a aplicação
// por api/index.js, portanto não deve abrir uma porta nesse caso.
if (require.main === module) {
    app.listen(PORT, "0.0.0.0", () => {
        console.log(`Sentinela rodando na porta ${PORT}`);
    });
}

module.exports = app;
