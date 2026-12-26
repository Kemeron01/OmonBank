// Package staff keeps the employees and departments of the bank.
package staff

import (
	"context"

	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type Employee struct {
	ID           int64            `json:"employee_id,string"`
	FirstName    string           `json:"first_name"`
	LastName     string           `json:"last_name"`
	Email        string           `json:"email"`
	Role         string           `json:"role"`
	Department   authn.Department `json:"department"`
	SupervisorID *int64           `json:"supervisor_id,string"`
	HireDate     date.Date        `json:"hire_date"`
}

func (e Employee) DisplayName() string { return e.FirstName + " " + e.LastName }

// Department is a record about a department. Code connects it with the rights.
type Department struct {
	ID        int64            `json:"department_id,string"`
	Code      authn.Department `json:"-"`
	Name      string           `json:"name"`
	Locations []string         `json:"locations"`
}

// Repository keeps employees and departments.
//
// DB: tables employee, department and department_location. The column
// department.code is not in the ERD, but the rights depend on it.
type Repository interface {
	// DB: INSERT INTO employee, return LastInsertId.
	CreateEmployee(ctx context.Context, e Employee) (int64, error)
	Employee(ctx context.Context, id int64) (Employee, error)
	UpdateEmployee(ctx context.Context, e Employee) error
	// Employees returns one page and the total. An empty department means all.
	Employees(ctx context.Context, department authn.Department, p store.Page) ([]Employee, int, error)

	// Departments returns all departments with their locations.
	Departments(ctx context.Context) ([]Department, error)
	// CreateDepartment is used only to fill an empty storage at the first start.
	CreateDepartment(ctx context.Context, d Department) error
}
