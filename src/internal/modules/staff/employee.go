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

// employee name
func (e Employee) DisplayName() string { return e.FirstName + " " + e.LastName }

type Department struct {
	ID        int64            `json:"department_id,string"`
	Code      authn.Department `json:"-"`
	Name      string           `json:"name"`
	Locations []string         `json:"locations"`
}

type Repository interface {
	CreateEmployee(ctx context.Context, e Employee) (int64, error)
	Employee(ctx context.Context, id int64) (Employee, error)
	UpdateEmployee(ctx context.Context, e Employee) error
	Employees(ctx context.Context, department authn.Department, p store.Page) ([]Employee, int, error)

	Departments(ctx context.Context) ([]Department, error)
	CreateDepartment(ctx context.Context, d Department) error
}
