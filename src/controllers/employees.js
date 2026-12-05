const Employee = require('../models/Employee');
const fs = require('fs/promises');
const path = require('path');

function picturePath(req) { return req.file ? `/uploads/${req.file.filename}` : undefined; }
function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

async function list(req, res, next) {
  try { res.status(200).json({ employees: await Employee.find({ user: req.auth.sub }).sort({ created_at: -1 }) }); } catch (e) { next(e); }
}
async function search(req, res, next) {
  try {
    const { department, position } = req.query;
    if (Object.keys(req.query).some(key => !['department', 'position'].includes(key)) ||
        [department, position].some(value => value !== undefined && (typeof value !== 'string' || value.trim().length > 80))) {
      return res.status(400).json({ error: 'Search accepts department and position values up to 80 characters' });
    }
    const filters = { user: req.auth.sub };
    if (department?.trim()) filters.department = { $regex: escapeRegex(department.trim()), $options: 'i' };
    if (position?.trim()) filters.position = { $regex: escapeRegex(position.trim()), $options: 'i' };
    res.status(200).json({ employees: await Employee.find(filters).sort({ created_at: -1 }) });
  } catch (e) { next(e); }
}
async function create(req, res, next) {
  try { const employee = await Employee.create({ ...req.body, profile_picture: picturePath(req) || '', user: req.auth.sub }); res.status(201).json({ message: 'Employee created', employee }); } catch (e) { if (req.file) await fs.unlink(req.file.path).catch(() => {}); next(e); }
}
async function get(req, res, next) {
  try { const employee = await Employee.findOne({ _id: req.params.eid, user: req.auth.sub }); if (!employee) return res.status(404).json({ error: 'Employee not found' }); res.status(200).json({ employee }); } catch (e) { next(e); }
}
async function update(req, res, next) {
  try { const fields = ['first_name', 'last_name', 'email', 'position', 'salary', 'date_of_joining', 'department']; const changes = Object.fromEntries(fields.filter(key => req.body[key] !== undefined).map(key => [key, req.body[key]])); if (req.file) changes.profile_picture = picturePath(req); else if (req.body.remove_profile_picture === 'true') changes.profile_picture = ''; const query = { _id: req.params.eid, user: req.auth.sub }; const previous = req.file || changes.profile_picture === '' ? await Employee.findOne(query).select('profile_picture') : null; const employee = await Employee.findOneAndUpdate(query, changes, { new: true, runValidators: true }); if (!employee) { if (req.file) await fs.unlink(req.file.path).catch(() => {}); return res.status(404).json({ error: 'Employee not found' }); } if (previous?.profile_picture && (req.file || changes.profile_picture === '')) await removePicture(previous.profile_picture); res.status(200).json({ message: 'Employee updated', employee }); } catch (e) { if (req.file) await fs.unlink(req.file.path).catch(() => {}); next(e); }
}
async function remove(req, res, next) {
  try { const employee = await Employee.findOneAndDelete({ _id: req.query.eid, user: req.auth.sub }); if (!employee) return res.status(404).json({ error: 'Employee not found' }); await removePicture(employee.profile_picture); res.status(204).end(); } catch (e) { next(e); }
}
async function removePicture(value) { if (!value?.startsWith('/uploads/')) return; const file = path.basename(value); await fs.unlink(path.join(__dirname, '../../uploads', file)).catch(() => {}); }
module.exports = { list, search, create, get, update, remove };
